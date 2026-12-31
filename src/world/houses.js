import * as THREE from 'three';

function createRng(seed = 2027) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Scales BoxGeometry UVs proportionally to world dimensions so shared
 * procedural textures (logs, stone, shingles, siding) never stretch or mutate
 * the global texture repeat settings.
 */
function scaleBoxUVs(geom, w, h, d, tileU = 1.6, tileV = 1.6) {
  const uv = geom.attributes.uv;
  if (!uv) return geom;
  const faceDims = [
    [d, h], // +x
    [d, h], // -x
    [w, d], // +y
    [w, d], // -y
    [w, h], // +z
    [w, h], // -z
  ];
  for (let f = 0; f < 6; f++) {
    const su = Math.max(0.25, faceDims[f][0] / tileU);
    const sv = Math.max(0.25, faceDims[f][1] / tileV);
    const offset = f * 4;
    for (let i = 0; i < 4; i++) {
      uv.setXY(offset + i, uv.getX(offset + i) * su, uv.getY(offset + i) * sv);
    }
  }
  uv.needsUpdate = true;
  return geom;
}

function makeScaledBox(w, h, d, mat, tileU = 1.6, tileV = 1.6) {
  const g = scaleBoxUVs(new THREE.BoxGeometry(w, h, d), w, h, d, tileU, tileV);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeTriangleShape(width, height) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(0, height);
  s.closePath();
  return s;
}

function makeGableWall(width, height, thickness, mat, tile = 1.55) {
  const shape = makeTriangleShape(width, height);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
  });
  geom.translate(0, 0, -thickness / 2);
  const uv = geom.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) / tile + 0.5, uv.getY(i) / tile);
    }
    uv.needsUpdate = true;
  }
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeGlowSprite(tex, colorHex, scale, opacity = 0.28) {
  const mat = new THREE.SpriteMaterial({
    map: tex || null,
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

function makeCatenaryPoints(p0, p1, sag = 0.16, segments = 14) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(p0, p1, t);
    p.y -= sag * Math.sin(Math.PI * t);
    pts.push(p);
  }
  return pts;
}

function addShadowFlags(obj, cast = true, receive = true) {
  obj.castShadow = cast;
  obj.receiveShadow = receive;
  return obj;
}

/**
 * Shared material factory. Gently reuses provided procedural textures and keeps
 * fallback colors tasteful in case any optional map is missing.
 */
function createMaterials(textures = {}) {
  const std = (opts) => new THREE.MeshStandardMaterial(opts);

  const snow = std({
    color: 0xf0f5fc,
    map: textures.snowMap || null,
    bumpMap: textures.snowBump || null,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.02,
  });

  const snowShadow = std({
    color: 0xe3edf9,
    map: textures.snowMap || null,
    bumpMap: textures.snowBump || null,
    bumpScale: 0.035,
    roughness: 0.9,
    metalness: 0.02,
  });

  const stone = std({
    color: 0xd9d2c7,
    map: textures.stoneWallMap || null,
    bumpMap: textures.stoneWallBump || null,
    bumpScale: 0.075,
    roughness: 0.92,
    metalness: 0.04,
  });

  const stoneDark = std({
    color: 0xbcb4a8,
    map: textures.stoneWallMap || null,
    bumpMap: textures.stoneWallBump || null,
    bumpScale: 0.08,
    roughness: 0.94,
    metalness: 0.04,
  });

  const woodLog = std({
    color: 0xdfb992,
    map: textures.woodLogMap || null,
    bumpMap: textures.woodLogBump || null,
    bumpScale: 0.06,
    roughness: 0.82,
    metalness: 0.03,
  });

  const woodDark = std({
    color: 0x8f6b4e,
    map: textures.woodDarkMap || null,
    roughness: 0.72,
    metalness: 0.06,
  });

  const woodRed = std({
    color: 0xe6c8c3,
    map: textures.paintedWoodRedMap || null,
    roughness: 0.76,
    metalness: 0.03,
  });
  if (!textures.paintedWoodRedMap) woodRed.color.setHex(0x8e2f2d);

  const woodBlue = std({
    color: 0xd9e5ee,
    map: textures.paintedWoodBlueMap || null,
    roughness: 0.76,
    metalness: 0.03,
  });
  if (!textures.paintedWoodBlueMap) woodBlue.color.setHex(0x557592);

  const plasterWarm = std({
    color: 0xf4ead8,
    map: textures.plasterWarmMap || null,
    roughness: 0.88,
    metalness: 0.02,
  });

  const creamTrim = std({
    color: 0xece3d2,
    roughness: 0.72,
    metalness: 0.04,
  });

  const roofShingle = std({
    color: 0x9aa2ad,
    map: textures.roofShingleMap || null,
    bumpMap: textures.roofShingleBump || null,
    bumpScale: 0.06,
    roughness: 0.86,
    metalness: 0.08,
  });

  const shutterRed = std({
    color: 0x7d2928,
    roughness: 0.74,
    metalness: 0.05,
  });

  const shutterGreen = std({
    color: 0x2f4f3c,
    roughness: 0.74,
    metalness: 0.05,
  });

  const shutterBlue = std({
    color: 0x3b5972,
    roughness: 0.74,
    metalness: 0.05,
  });

  const shutterCream = std({
    color: 0xe6dcc9,
    roughness: 0.74,
    metalness: 0.04,
  });

  const iron = std({
    color: 0x22262f,
    roughness: 0.45,
    metalness: 0.72,
  });

  const brass = std({
    color: 0xd9ae5f,
    roughness: 0.3,
    metalness: 0.85,
  });

  const copperAged = std({
    color: 0x5c7d74,
    roughness: 0.48,
    metalness: 0.45,
  });

  const flueDark = std({
    color: 0x1a1716,
    roughness: 0.96,
    metalness: 0.0,
  });

  const terracotta = std({
    color: 0x9c553b,
    roughness: 0.84,
    metalness: 0.04,
  });

  const wreathGreen = std({
    color: 0x214a2f,
    roughness: 0.86,
    metalness: 0.02,
  });

  const berryRed = std({
    color: 0xb9282c,
    roughness: 0.4,
    metalness: 0.08,
  });

  const ribbonGold = std({
    color: 0xd8a84a,
    roughness: 0.42,
    metalness: 0.38,
  });

  const logEnd = std({
    color: 0xc99c6d,
    roughness: 0.85,
    metalness: 0.02,
  });

  const wire = std({
    color: 0x1b1e24,
    roughness: 0.85,
    metalness: 0.2,
  });

  const lanternCore = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: new THREE.Color(0xffb852),
    emissiveIntensity: 2.05,
    roughness: 0.2,
    metalness: 0.0,
    toneMapped: false,
  });

  const icicle = new THREE.MeshStandardMaterial({
    color: 0xd9efff,
    emissive: new THREE.Color(0x5b94c8),
    emissiveIntensity: 0.18,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.72,
  });

  const windowBase = {
    warm: std({
      color: 0xffd592,
      map: textures.windowWarmMap || null,
      emissive: new THREE.Color(0xffbe5d),
      emissiveMap: textures.windowWarmMap || null,
      emissiveIntensity: 1.65,
      roughness: 0.25,
      metalness: 0.08,
      toneMapped: false,
    }),
    alt: std({
      color: 0xffd08a,
      map: textures.windowWarmAltMap || textures.windowWarmMap || null,
      emissive: new THREE.Color(0xffb554),
      emissiveMap: textures.windowWarmAltMap || textures.windowWarmMap || null,
      emissiveIntensity: 1.78,
      roughness: 0.24,
      metalness: 0.08,
      toneMapped: false,
    }),
  };

  return {
    snow,
    snowShadow,
    stone,
    stoneDark,
    woodLog,
    woodDark,
    woodRed,
    woodBlue,
    plasterWarm,
    creamTrim,
    roofShingle,
    shutterRed,
    shutterGreen,
    shutterBlue,
    shutterCream,
    iron,
    brass,
    copperAged,
    flueDark,
    terracotta,
    wreathGreen,
    berryRed,
    ribbonGold,
    logEnd,
    wire,
    lanternCore,
    icicle,
    windowBase,
    glowTex: textures.softGlowSprite || null,
  };
}

/**
 * Adds a window material clone so each house/window can flicker gently & independently
 * while sharing the exact same texture maps.
 */
function makeWindowMat(mats, flickerList, rng, useAlt = false, baseIntensity = 1.68) {
  const src = useAlt ? mats.windowBase.alt : mats.windowBase.warm;
  const mat = src.clone();
  mat.emissiveIntensity = baseIntensity;
  flickerList.push({
    mat,
    base: baseIntensity,
    phase: rng() * Math.PI * 2,
    speed: 1.2 + rng() * 1.4,
    amp: 0.07 + rng() * 0.08,
  });
  return mat;
}

function createSnowPillow(length, radius, heightScale, mat, rng) {
  const g = new THREE.CapsuleGeometry(radius, Math.max(0.02, length - radius * 2), 5, 10);
  g.rotateZ(Math.PI / 2);
  g.scale(1, heightScale, 1.05 + (rng ? rng() * 0.12 : 0));
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function createWreath(mats, scale = 1, bowMat = null) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 8, 18), mats.wreathGreen);
  ring.castShadow = false;
  ring.receiveShadow = true;
  g.add(ring);

  // Subtle evergreen tufts around wreath for organic miniature silhouette
  const tuftGeo = new THREE.SphereGeometry(0.032, 6, 5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tuft = new THREE.Mesh(tuftGeo, mats.wreathGreen);
    tuft.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.015);
    tuft.scale.set(1.1, 0.9, 0.65);
    g.add(tuft);
  }

  // Tiny crimson holly berries
  const berryGeo = new THREE.SphereGeometry(0.016, 6, 5);
  const berryAngles = [0.3, 1.4, 2.5, 3.6, 5.2, 5.9];
  for (const a of berryAngles) {
    const b = new THREE.Mesh(berryGeo, mats.berryRed);
    b.position.set(Math.cos(a) * 0.112, Math.sin(a) * 0.112, 0.038);
    g.add(b);
  }

  // Ribbon bow at bottom/top (top looks super festive on doors!)
  const useBowMat = bowMat || mats.berryRed;
  const bow = new THREE.Group();
  bow.position.set(0, 0.105, 0.04);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), useBowMat);
  bow.add(knot);
  const loopGeo = new THREE.TorusGeometry(0.03, 0.011, 6, 10);
  const lLoop = new THREE.Mesh(loopGeo, useBowMat);
  lLoop.position.set(-0.03, 0.008, 0);
  lLoop.rotation.set(0.2, 0.3, 0.35);
  lLoop.scale.set(1.2, 0.85, 0.7);
  bow.add(lLoop);
  const rLoop = new THREE.Mesh(loopGeo, useBowMat);
  rLoop.position.set(0.03, 0.008, 0);
  rLoop.rotation.set(0.2, -0.3, -0.35);
  rLoop.scale.set(1.2, 0.85, 0.7);
  bow.add(rLoop);
  const tailGeo = new THREE.BoxGeometry(0.018, 0.065, 0.008);
  const lTail = new THREE.Mesh(tailGeo, useBowMat);
  lTail.position.set(-0.018, -0.038, -0.002);
  lTail.rotation.z = -0.25;
  bow.add(lTail);
  const rTail = new THREE.Mesh(tailGeo, useBowMat);
  rTail.position.set(0.018, -0.038, -0.002);
  rTail.rotation.z = 0.25;
  bow.add(rTail);
  g.add(bow);

  g.scale.setScalar(scale);
  return g;
}

function createLantern(mats, glowList, scale = 1, stemLen = 0.14) {
  const g = new THREE.Group();

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, stemLen, 6), mats.iron);
  stem.position.y = -stemLen / 2;
  g.add(stem);

  const bodyY = -stemLen - 0.07;

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.065, 4), mats.iron);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = bodyY + 0.075;
  g.add(cap);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), mats.brass);
  finial.position.y = bodyY + 0.11;
  g.add(finial);

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.115, 0.088), mats.lanternCore.clone());
  core.position.y = bodyY;
  g.add(core);

  // Subtle corner cage bars
  const barGeo = new THREE.BoxGeometry(0.012, 0.125, 0.012);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const bar = new THREE.Mesh(barGeo, mats.iron);
      bar.position.set(sx * 0.048, bodyY, sz * 0.048);
      g.add(bar);
    }
  }

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.11), mats.iron);
  base.position.y = bodyY - 0.068;
  g.add(base);

  const glow = makeGlowSprite(mats.glowTex, 0xffbe5c, 0.72, 0.34);
  glow.position.y = bodyY;
  g.add(glow);

  glowList.push({
    coreMat: core.material,
    sprite: glow,
    baseOpacity: 0.34,
    phase: Math.random() * 6.28,
  });

  g.scale.setScalar(scale);
  return g;
}

function createWindow(w, h, mats, flickerList, rng, opts = {}) {
  const {
    frameMat = mats.woodDark,
    shutterMat = null,
    useAlt = false,
    intensity = 1.66,
    snowLintel = true,
    mullions = true,
    glowScale = 0.95,
    glowOpacity = 0.24,
    windowBox = false,
  } = opts;

  const g = new THREE.Group();
  const paneMat = makeWindowMat(mats, flickerList, rng, useAlt, intensity);

  // Glowing inner pane sitting slightly proud of wall to avoid z-fighting
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paneMat);
  pane.position.z = 0.016;
  g.add(pane);

  // Dark wooden outer frame (4 crisp jambs)
  const ft = 0.05;
  const fd = 0.065;
  const left = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(ft, h + ft * 1.4, fd), frameMat), true, true);
  left.position.set(-w / 2 - ft / 2 + 0.01, 0, fd / 2);
  g.add(left);
  const right = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(ft, h + ft * 1.4, fd), frameMat), true, true);
  right.position.set(w / 2 + ft / 2 - 0.01, 0, fd / 2);
  g.add(right);

  const top = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(w + ft * 2.6, ft * 1.15, fd * 1.25), frameMat), true, true);
  top.position.set(0, h / 2 + ft / 2, fd * 0.56);
  g.add(top);

  // Protruding sill + soft puffy snow cushion
  const sill = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(w + ft * 3.1, 0.055, 0.13), frameMat), true, true);
  sill.position.set(0, -h / 2 - 0.032, 0.055);
  g.add(sill);

  const sillSnow = createSnowPillow(w + ft * 2.8, 0.038, 0.65, mats.snow, rng);
  sillSnow.position.set(0, -h / 2 - 0.002, 0.088);
  g.add(sillSnow);

  if (snowLintel) {
    const lintelSnow = createSnowPillow(w + ft * 2.4, 0.034, 0.62, mats.snow, rng);
    lintelSnow.position.set(0, h / 2 + ft + 0.018, 0.065);
    g.add(lintelSnow);
  }

  // Real 3D mullions
  if (mullions) {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.024, h, 0.022), frameMat);
    vBar.position.set(0, 0, 0.026);
    g.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.024, 0.022), frameMat);
    hBar.position.set(0, h * 0.06, 0.026);
    g.add(hBar);
  }

  // Optional open painted shutters flanking the window
  if (shutterMat) {
    const sw = Math.max(0.14, w * 0.36);
    const sd = 0.03;
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      const board = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(sw, h + 0.02, sd), shutterMat), true, true);
      sh.add(board);
      // Tiny horizontal slats for detail
      const slatGeo = new THREE.BoxGeometry(sw * 0.78, 0.02, 0.014);
      for (const sy of [-0.28, 0, 0.28]) {
        const slat = new THREE.Mesh(slatGeo, frameMat);
        slat.position.set(0, sy * h, sd / 2 + 0.005);
        sh.add(slat);
      }
      sh.position.set(side * (w / 2 + ft + sw / 2 + 0.01), 0, 0.032);
      sh.rotation.y = side * -0.14;
      g.add(sh);
    }
  }

  // Optional snowy planter box below sill
  if (windowBox) {
    const box = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.1, 0.11), mats.woodDark), true, true);
    box.position.set(0, -h / 2 - 0.105, 0.075);
    g.add(box);
    for (let i = -1; i <= 1; i++) {
      const twig = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), mats.wreathGreen);
      twig.position.set(i * (w * 0.28), -h / 2 - 0.02, 0.095);
      twig.rotation.z = (rng() - 0.5) * 0.2;
      g.add(twig);
    }
  }

  if (glowScale > 0) {
    const halo = makeGlowSprite(mats.glowTex, 0xffbe5b, Math.max(w, h) * 1.45 * glowScale, glowOpacity);
    halo.position.set(0, 0, 0.16);
    g.add(halo);
  }

  return g;
}

function createRoundWindow(radius, mats, flickerList, rng, opts = {}) {
  const { frameMat = mats.woodDark, intensity = 1.72, glowScale = 1.0 } = opts;
  const g = new THREE.Group();

  const paneMat = makeWindowMat(mats, flickerList, rng, true, intensity);
  const pane = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), paneMat);
  pane.position.z = 0.016;
  g.add(pane);

  const ring = addShadowFlags(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.042, 8, 22), frameMat), true, true);
  ring.position.z = 0.032;
  g.add(ring);

  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.024, radius * 1.9, 0.024), frameMat);
  vBar.position.z = 0.028;
  g.add(vBar);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.9, 0.024, 0.024), frameMat);
  hBar.position.z = 0.028;
  g.add(hBar);

  // Cute arched snow eyebrow over the top arc
  const brow = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 0.045, 0.035, 7, 14, Math.PI * 0.85),
    mats.snow
  );
  brow.rotation.z = Math.PI * 0.075;
  brow.position.z = 0.05;
  g.add(brow);

  const halo = makeGlowSprite(mats.glowTex, 0xffbd59, radius * 4.2 * glowScale, 0.25);
  halo.position.z = 0.16;
  g.add(halo);

  return g;
}

function createArchedDoor(w, h, mats, flickerList, rng, opts = {}) {
  const {
    frameMat = mats.creamTrim,
    doorMat = mats.woodDark,
    hasWreath = true,
    hasPane = true,
    bowMat = mats.berryRed,
  } = opts;
  const g = new THREE.Group();
  const r = w / 2;
  const bodyH = Math.max(0.2, h - r);

  // Arched door slab
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-r, 0);
  doorShape.lineTo(r, 0);
  doorShape.lineTo(r, bodyH);
  doorShape.absarc(0, bodyH, r, 0, Math.PI, false);
  doorShape.closePath();

  const doorGeom = new THREE.ExtrudeGeometry(doorShape, { depth: 0.06, bevelEnabled: false });
  const door = addShadowFlags(new THREE.Mesh(doorGeom, doorMat), true, true);
  door.position.z = 0.01;
  g.add(door);

  // Subtle raised surround trim
  const trimShape = new THREE.Shape();
  const tr = r + 0.055;
  trimShape.moveTo(-tr, 0);
  trimShape.lineTo(tr, 0);
  trimShape.lineTo(tr, bodyH);
  trimShape.absarc(0, bodyH, tr, 0, Math.PI, false);
  trimShape.closePath();
  trimShape.holes.push(doorShape);

  const trimGeom = new THREE.ExtrudeGeometry(trimShape, { depth: 0.085, bevelEnabled: false });
  const trim = addShadowFlags(new THREE.Mesh(trimGeom, frameMat), true, true);
  trim.position.z = 0.005;
  g.add(trim);

  // Horizontal panel molding
  const panelLine = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.03, 0.018), mats.iron);
  panelLine.position.set(0, bodyH * 0.48, 0.072);
  g.add(panelLine);

  // Small glowing door window pane
  if (hasPane && !hasWreath) {
    const pMat = makeWindowMat(mats, flickerList, rng, false, 1.55);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.42, w * 0.36), pMat);
    p.position.set(0, bodyH + r * 0.05, 0.074);
    g.add(p);
  }

  // Brass doorknob
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), mats.brass);
  knob.position.set(w * 0.31, bodyH * 0.56, 0.085);
  g.add(knob);

  // Festive Christmas wreath mounted right on the door
  if (hasWreath) {
    const wreath = createWreath(mats, 0.92 * (w / 0.54), bowMat);
    wreath.position.set(0, bodyH + 0.02, 0.082);
    g.add(wreath);
  }

  // Tiny doorstep stone threshold
  const step = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.07, 0.16), mats.stone), true, true);
  step.position.set(0, 0.035, 0.09);
  g.add(step);

  return g;
}

function createChimney(w, d, h, mats, rng, opts = {}) {
  const { mat = mats.stone, capMat = mats.stoneDark, fluePot = false } = opts;
  const g = new THREE.Group();

  const shaft = makeScaledBox(w, h, d, mat, 1.1, 1.1);
  shaft.position.y = h / 2;
  g.add(shaft);

  // Corbeled cap collar
  const collar = makeScaledBox(w + 0.12, 0.12, d + 0.12, capMat, 1.1, 1.1);
  collar.position.y = h + 0.05;
  g.add(collar);

  const lip = makeScaledBox(w + 0.06, 0.08, d + 0.06, capMat, 1.1, 1.1);
  lip.position.y = h + 0.14;
  g.add(lip);

  // Soft snow collar mounds resting on ledges
  for (const sz of [-1, 1]) {
    const m = createSnowPillow(w + 0.08, 0.045, 0.65, mats.snow, rng);
    m.position.set(0, h + 0.18, sz * (d / 2 + 0.01));
    g.add(m);
  }
  for (const sx of [-1, 1]) {
    const m = createSnowPillow(d + 0.04, 0.042, 0.65, mats.snow, rng);
    m.rotation.y = Math.PI / 2;
    m.position.set(sx * (w / 2 + 0.01), h + 0.18, 0);
    g.add(m);
  }

  let topY = h + 0.185;
  if (fluePot) {
    const pot = addShadowFlags(
      new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.24, Math.min(w, d) * 0.28, 0.22, 10), mats.terracotta),
      true,
      true
    );
    pot.position.y = h + 0.26;
    g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.24, 0.028, 6, 12), mats.terracotta);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = h + 0.36;
    g.add(rim);
    const flue = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w, d) * 0.2, 10), mats.flueDark);
    flue.rotation.x = -Math.PI / 2;
    flue.position.y = h + 0.362;
    g.add(flue);
    topY = h + 0.39;
  } else {
    const flue = addShadowFlags(
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.02, d * 0.56), mats.flueDark),
      false,
      false
    );
    flue.position.y = h + 0.182;
    g.add(flue);
  }

  return { group: g, topLocal: new THREE.Vector3(0, topY, 0) };
}

/**
 * Builds a complete sculpted pitched roof with shingle slopes, gable walls,
 * fascia bargeboards, thick puffy rounded snow caps, ridge roll, scalloped
 * eave pillows, and exact anchor points for icicles & fairy lights!
 */
function createPitchedRoof(width, depth, ridgeH, mats, rng, opts = {}) {
  const {
    wallMat = mats.woodLog,
    trimMat = mats.woodDark,
    overhangX = 0.28,
    overhangZ = 0.26,
    snowThickness = 0.14,
    includeGables = true,
    ridgeAxis = 'z', // 'z' means ridge runs along local Z (gable faces +Z & -Z)
    scallops = true,
    icicleList = null,
    icicleTargetParent = null,
    icicleDensity = 0.38,
    icicleScale = 1.0,
    eaveLightOffsetY = -0.04,
  } = opts;

  const g = new THREE.Group();

  // Work canonically with ridge along Z; rotate 90 deg if ridgeAxis === 'x'
  const spanW = ridgeAxis === 'z' ? width : depth;
  const runL = ridgeAxis === 'z' ? depth : width;

  if (includeGables) {
    const gWall = makeGableWall(spanW, ridgeH, runL, wallMat, 1.55);
    g.add(gWall);
  }

  const halfSpan = spanW / 2 + overhangX;
  const slopeLen = Math.hypot(halfSpan, ridgeH);
  const slopeAngle = Math.atan2(ridgeH, halfSpan);
  const roofLen = runL + overhangZ * 2;
  const deckT = 0.09;

  const leftSlopeX = -halfSpan / 2;
  const rightSlopeX = halfSpan / 2;
  const slopeMidY = ridgeH / 2;

  for (const side of [-1, 1]) {
    // Shingle deck
    const deck = makeScaledBox(slopeLen, deckT, roofLen, mats.roofShingle, 1.35, 1.35);
    const rotZ = side === -1 ? slopeAngle : -slopeAngle;
    const nx = side * Math.sin(slopeAngle);
    const ny = Math.cos(slopeAngle);

    deck.rotation.z = rotZ;
    deck.position.set(
      (side * halfSpan) / 2 + nx * (deckT * 0.4),
      slopeMidY + ny * (deckT * 0.4),
      0
    );
    g.add(deck);

    // Puffy beveled snow slab resting atop shingles
    const snowW = slopeLen + 0.08;
    const snowL = roofLen + 0.08;
    const snowSlab = addShadowFlags(
      new THREE.Mesh(
        new THREE.BoxGeometry(snowW, snowThickness, snowL),
        mats.snow
      ),
      true,
      true
    );
    snowSlab.rotation.z = rotZ;
    snowSlab.position.set(
      (side * halfSpan) / 2 + nx * (deckT + snowThickness * 0.36),
      slopeMidY + ny * (deckT + snowThickness * 0.36),
      0
    );
    g.add(snowSlab);

    // Soft sculpted puffy snow crest pillow on top of the slope for rounded miniature volume
    const puffGeo = new THREE.CapsuleGeometry(snowThickness * 0.72, Math.max(0.2, roofLen - 0.16), 5, 10);
    puffGeo.rotateX(Math.PI / 2);
    const puff = addShadowFlags(new THREE.Mesh(puffGeo, mats.snow), true, true);
    puff.scale.set(slopeLen * 0.42 / (snowThickness * 0.72), 0.56, 1.0);
    puff.rotation.z = rotZ;
    puff.position.set(
      (side * halfSpan) / 2 + nx * (deckT + snowThickness * 0.68),
      slopeMidY + ny * (deckT + snowThickness * 0.68),
      0
    );
    g.add(puff);

    // Decorative fascia trim along front/back rakes
    for (const zSide of [-1, 1]) {
      const barge = addShadowFlags(
        new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.04, 0.085, 0.055), trimMat),
        true,
        true
      );
      barge.rotation.z = rotZ;
      barge.position.set(
        (side * halfSpan) / 2 + nx * 0.015,
        slopeMidY + ny * 0.015,
        zSide * (roofLen / 2 - 0.015)
      );
      g.add(barge);
    }

    // Thick scalloped snow pillows overhanging the lower eave
    const eaveX = side * halfSpan + nx * (deckT * 0.4 + snowThickness * 0.32);
    const eaveY = Math.max(-0.08, ny * (deckT * 0.4 + snowThickness * 0.32) - overhangX * Math.tan(slopeAngle) * 0.02);
    const eaveLowX = side * halfSpan;
    const eaveLowY = 0;

    if (scallops) {
      const count = Math.max(4, Math.round(roofLen / 0.46));
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const pz = -roofLen / 2 + t * roofLen;
        const r = 0.085 + rng() * 0.03;
        const pillow = addShadowFlags(new THREE.Mesh(new THREE.SphereGeometry(r, 8, 7), mats.snow), true, true);
        pillow.scale.set(1.2, 0.72 + rng() * 0.16, (roofLen / count) * 0.64 / r);
        pillow.position.set(
          eaveLowX + side * 0.02 + nx * 0.06,
          eaveLowY + ny * (deckT + 0.03),
          pz
        );
        g.add(pillow);
      }
    }

    // Slight snow roll along front & back rakes
    for (const zSide of [-1, 1]) {
      const rakeRoll = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.068, Math.max(0.1, slopeLen - 0.12), 4, 8),
        mats.snow
      );
      rakeRoll.rotation.z = rotZ + Math.PI / 2;
      rakeRoll.scale.set(0.85, 1.0, 0.9);
      rakeRoll.position.set(
        (side * halfSpan) / 2 + nx * (deckT + snowThickness * 0.52),
        slopeMidY + ny * (deckT + snowThickness * 0.52),
        zSide * (roofLen / 2 + 0.02)
      );
      g.add(rakeRoll);
    }

    // Queue glistening icicle anchor coordinates along this eave
    if (icicleList) {
      const iCount = Math.max(3, Math.floor(roofLen / icicleDensity));
      for (let i = 0; i < iCount; i++) {
        if (rng() < 0.22) continue; // natural irregular spacing
        const pz = -roofLen / 2 + 0.14 + (i / Math.max(1, iCount - 1)) * (roofLen - 0.28) + (rng() - 0.5) * 0.08;
        const localPos = new THREE.Vector3(
          eaveLowX + side * 0.015,
          eaveLowY + eaveLightOffsetY + 0.02,
          pz
        );
        icicleList.push({
          parent: g,
          localPos,
          len: (0.11 + rng() * 0.17) * icicleScale,
          rad: (0.018 + rng() * 0.012) * Math.sqrt(icicleScale),
        });
      }
    }
  }

  // Smooth rounded snow ridge cap seamlessly joining both slopes at the peak
  const ridgeCap = addShadowFlags(
    new THREE.Mesh(
      new THREE.CapsuleGeometry(snowThickness * 0.78, Math.max(0.1, roofLen - 0.06), 6, 12),
      mats.snow
    ),
    true,
    true
  );
  ridgeCap.rotation.x = Math.PI / 2;
  ridgeCap.scale.set(1.22, 1.0, 0.85);
  ridgeCap.position.set(0, ridgeH + deckT + snowThickness * 0.42, 0);
  g.add(ridgeCap);

  // Subtle decorative peak finial? Kept optional; main anchor points returned cleanly
  const toAxis = (v) => {
    const out = v.clone();
    if (ridgeAxis === 'x') out.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    return out;
  };

  if (ridgeAxis === 'x') {
    g.rotation.y = Math.PI / 2;
  }

  return {
    group: g,
    frontLeft: toAxis(new THREE.Vector3(-halfSpan, -0.02, roofLen / 2 + 0.02)),
    frontPeak: toAxis(new THREE.Vector3(0, ridgeH - 0.03, roofLen / 2 + 0.04)),
    frontRight: toAxis(new THREE.Vector3(halfSpan, -0.02, roofLen / 2 + 0.02)),
    backLeft: toAxis(new THREE.Vector3(-halfSpan, -0.02, -roofLen / 2 - 0.02)),
    backPeak: toAxis(new THREE.Vector3(0, ridgeH - 0.03, -roofLen / 2 - 0.04)),
    backRight: toAxis(new THREE.Vector3(halfSpan, -0.02, -roofLen / 2 - 0.02)),
    roofLen,
    halfSpan,
  };
}

/**
 * Adds a small cozy roof dormer with its own snowy gable roof & warm window.
 */
function createDormer(w, d, wallH, ridgeH, mats, flickerList, rng, opts = {}) {
  const { wallMat = mats.plasterWarm, trimMat = mats.woodDark, shutterMat = null } = opts;
  const g = new THREE.Group();

  const body = makeScaledBox(w, wallH, d, wallMat, 1.2, 1.2);
  body.position.y = wallH / 2;
  g.add(body);

  const roof = createPitchedRoof(w, d, ridgeH, mats, rng, {
    wallMat,
    trimMat,
    overhangX: 0.12,
    overhangZ: 0.16,
    snowThickness: 0.09,
    scallops: false,
  });
  roof.group.position.y = wallH;
  g.add(roof.group);

  const win = createWindow(w * 0.56, wallH * 0.62, mats, flickerList, rng, {
    frameMat: trimMat,
    shutterMat,
    glowScale: 0.85,
    glowOpacity: 0.22,
    useAlt: rng() > 0.5,
    intensity: 1.72,
  });
  win.position.set(0, wallH * 0.52, d / 2);
  g.add(win);

  return g;
}

/**
 * Sculpted puffy snow drifts hugging the base of a cottage foundation so it
 * settles seamlessly into the snowy village terrain.
 */
function createSnowSkirt(w, d, baseY, mats, rng) {
  const g = new THREE.Group();
  const count = 10;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const angle = t * Math.PI * 2 + (rng() - 0.5) * 0.22;
    const rx = Math.cos(angle) * (w * 0.54 + 0.05);
    const rz = Math.sin(angle) * (d * 0.54 + 0.05);
    const r = 0.24 + rng() * 0.18;
    const drift = addShadowFlags(new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mats.snowShadow), false, true);
    drift.scale.set(1.5 + rng() * 0.5, 0.36 + rng() * 0.18, 1.15 + rng() * 0.3);
    drift.position.set(rx, baseY + r * 0.12, rz);
    drift.rotation.y = -angle;
    g.add(drift);
  }
  return g;
}

/**
 * Draped porch steps extending below baseY so stairs never hover on slopes.
 */
function createPorchSteps(w, count, topY, startZ, mats) {
  const g = new THREE.Group();
  const stepH = 0.14;
  const stepD = 0.18;
  for (let i = 0; i < count; i++) {
    const sy = topY - i * stepH;
    const totalH = stepH + 0.55; // solid masonry plinth plunging down into snow
    const step = makeScaledBox(w, totalH, stepD, mats.woodDark, 1.1, 1.1);
    step.position.set(0, sy - totalH / 2, startZ + i * stepD + stepD / 2);
    g.add(step);

    // Subtle snow dusting along outer sides of tread
    const dust = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.025, stepD * 0.72), mats.snow);
    dust.position.set(w * 0.36, sy + 0.01, startZ + i * stepD + stepD / 2);
    g.add(dust);
    const dustL = dust.clone();
    dustL.position.x = -w * 0.36;
    g.add(dustL);
  }
  return g;
}

function addFairyStrand(localPts, parent, wireMat, bulbCollector, rng, bulbStep = 0.24, palette = null) {
  if (localPts.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(localPts);
  const tubeGeo = new THREE.TubeGeometry(curve, Math.max(8, localPts.length * 2), 0.01, 5, false);
  const wireMesh = new THREE.Mesh(tubeGeo, wireMat);
  wireMesh.castShadow = false;
  wireMesh.receiveShadow = false;
  parent.add(wireMesh);

  const length = curve.getLength();
  const count = Math.max(3, Math.floor(length / bulbStep));
  const defaultPalette = [
    new THREE.Color(0xffd27a), // warm gold
    new THREE.Color(0xffa94d), // cozy amber
    new THREE.Color(0xff6b6b), // soft ruby-red
    new THREE.Color(0xa6dcff), // pale ice-blue
    new THREE.Color(0xffdf99), // champagne
  ];
  const colors = palette || defaultPalette;

  for (let i = 1; i < count; i++) {
    const t = i / count;
    const p = curve.getPoint(t);
    p.y -= 0.022;
    const col = colors[Math.floor(rng() * colors.length)].clone();
    bulbCollector.push({
      parent,
      localPos: p,
      color: col,
      phase: rng() * Math.PI * 2,
      speed: 1.4 + rng() * 2.1,
      scale: 0.88 + rng() * 0.28,
    });
  }
}

/**
 * Computes a rock-solid house placement height by sampling center and footprint corners.
 * Returns { baseY, foundationDepth } where foundation plunges safely below the lowest corner.
 */
function sampleHouseBase(getTerrainHeight, x, z, rotY, halfW, halfD) {
  const centerY = getTerrainHeight(x, z);
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const corners = [
    [-halfW, -halfD],
    [halfW, -halfD],
    [-halfW, halfD],
    [halfW, halfD],
  ];
  let minY = centerY;
  let maxY = centerY;
  for (const [cx, cz] of corners) {
    const wx = x + cx * cos + cz * sin;
    const wz = z - cx * sin + cz * cos;
    const hy = getTerrainHeight(wx, wz);
    if (hy < minY) minY = hy;
    if (hy > maxY) maxY = hy;
  }
  // Seat house slightly above center/average so door steps stay crisp and clear
  const baseY = Math.max(centerY, maxY * 0.3 + centerY * 0.7) + 0.04;
  // Extend stone foundation deep below the lowest corner (guaranteed >= 1.25 below terrain)
  const foundationDepth = Math.max(1.45, baseY - minY + 1.25);
  return { baseY, foundationDepth };
}

function addFoundation(parent, w, d, depth, mats, plinthTopY = 0.32) {
  const totalH = depth + plinthTopY;
  const f = makeScaledBox(w + 0.14, totalH, d + 0.14, mats.stone, 1.35, 1.35);
  f.position.y = plinthTopY - totalH / 2;
  parent.add(f);

  // Subtle stone water-table ledge wrapping top of foundation
  const ledge = makeScaledBox(w + 0.22, 0.08, d + 0.22, mats.stoneDark, 1.35, 1.35);
  ledge.position.y = plinthTopY + 0.02;
  parent.add(ledge);
}

/* ============================================================================
 * 1. HERO GRAND ALPINE LODGE / BELL COTTAGE (-4.6, -4.4)
 * ============================================================================ */
function buildAlpineLodge(mats, ctx) {
  const { flickerList, glowList, bulbCollector, icicleCollector, rng } = ctx;
  const house = new THREE.Group();
  house.name = 'hero_alpine_lodge';

  const mw = 2.65;
  const md = 1.9;
  const plinthH = 0.42;
  const wallH = 1.65;
  const topY = plinthH + wallH;

  // Deep foundation under main lodge
  addFoundation(house, mw, md, ctx.foundationDepth, mats, plinthH);

  // Lower stone-clad level + upper alpine warm timber story
  const lowerH = 0.76;
  const lowerBody = makeScaledBox(mw, lowerH, md, mats.stone, 1.4, 1.2);
  lowerBody.position.y = plinthH + lowerH / 2;
  house.add(lowerBody);

  const upperH = wallH - lowerH;
  const upperBody = makeScaledBox(mw + 0.08, upperH, md + 0.08, mats.woodLog, 1.5, 1.15);
  upperBody.position.y = plinthH + lowerH + upperH / 2;
  house.add(upperBody);

  // Horizontal dark timber belt beam between stories
  const belt = makeScaledBox(mw + 0.22, 0.1, md + 0.22, mats.woodDark, 1.6, 1.0);
  belt.position.y = plinthH + lowerH;
  house.add(belt);

  // Corner timber pilasters for authentic alpine chalet framing
  const pilGeo = new THREE.BoxGeometry(0.14, wallH + 0.04, 0.14);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = addShadowFlags(new THREE.Mesh(pilGeo, mats.woodDark), true, true);
      p.position.set(sx * (mw / 2 + 0.02), plinthH + wallH / 2, sz * (md / 2 + 0.02));
      house.add(p);
    }
  }

  // Main pitched chalet roof (ridge along X so broad majestic front faces +Z!)
  const mainRoof = createPitchedRoof(mw + 0.1, md + 0.1, 1.18, mats, rng, {
    wallMat: mats.woodLog,
    trimMat: mats.woodDark,
    overhangX: 0.34,
    overhangZ: 0.28,
    snowThickness: 0.16,
    ridgeAxis: 'x',
    icicleList: icicleCollector,
    icicleTargetParent: house,
    icicleDensity: 0.36,
    icicleScale: 1.08,
  });
  mainRoof.group.position.y = topY;
  house.add(mainRoof.group);

  // Front cross-wing creating an authentic L-shaped chalet silhouette
  const ww = 1.18;
  const wd = 0.88;
  const wx = 0.62;
  const wz = md / 2 + wd / 2 - 0.12;
  addFoundation(house, ww, wd, ctx.foundationDepth, mats, plinthH);
  // Shift foundation to wing center
  house.children[house.children.length - 1].position.x = wx;
  house.children[house.children.length - 1].position.z = wz;
  house.children[house.children.length - 2].position.x = wx;
  house.children[house.children.length - 2].position.z = wz;

  const wingGroup = new THREE.Group();
  wingGroup.position.set(wx, 0, wz);
  const wingLower = makeScaledBox(ww, lowerH, wd, mats.stone, 1.3, 1.2);
  wingLower.position.y = plinthH + lowerH / 2;
  wingGroup.add(wingLower);
  const wingUpper = makeScaledBox(ww + 0.04, upperH * 0.92, wd + 0.04, mats.plasterWarm, 1.35, 1.2);
  wingUpper.position.y = plinthH + lowerH + upperH * 0.46;
  wingGroup.add(wingUpper);

  // Half-timber cross accents on wing gable
  const wingTop = plinthH + lowerH + upperH * 0.92;
  const wingRoof = createPitchedRoof(ww + 0.06, wd + 0.12, 0.82, mats, rng, {
    wallMat: mats.plasterWarm,
    trimMat: mats.woodDark,
    overhangX: 0.24,
    overhangZ: 0.24,
    snowThickness: 0.125,
    ridgeAxis: 'z',
    icicleList: icicleCollector,
    icicleTargetParent: wingGroup,
    icicleDensity: 0.34,
    icicleScale: 0.9,
  });
  wingRoof.group.position.y = wingTop;
  wingGroup.add(wingRoof.group);

  // Warm windows on wing front & right side
  const wingGroundWin = createWindow(0.46, 0.48, mats, flickerList, rng, {
    shutterMat: mats.shutterGreen,
    windowBox: true,
    useAlt: false,
    intensity: 1.78,
    glowScale: 1.15,
    glowOpacity: 0.28,
  });
  wingGroundWin.position.set(0, plinthH + 0.42, wd / 2);
  wingGroup.add(wingGroundWin);

  const wingUpperWin = createWindow(0.42, 0.46, mats, flickerList, rng, {
    shutterMat: mats.shutterRed,
    useAlt: true,
    intensity: 1.72,
    glowScale: 1.05,
    glowOpacity: 0.25,
  });
  wingUpperWin.position.set(0, plinthH + lowerH + upperH * 0.46, wd / 2 + 0.02);
  wingGroup.add(wingUpperWin);

  const wingPeakRound = createRoundWindow(0.16, mats, flickerList, rng, { intensity: 1.8 });
  wingPeakRound.position.set(0, wingTop + 0.36, wd / 2 + 0.06);
  wingGroup.add(wingPeakRound);

  const wingSideWin = createWindow(0.38, 0.42, mats, flickerList, rng, {
    shutterMat: mats.shutterGreen,
    glowScale: 0.85,
  });
  wingSideWin.rotation.y = Math.PI / 2;
  wingSideWin.position.set(ww / 2, plinthH + 0.42, 0);
  wingGroup.add(wingSideWin);

  house.add(wingGroup);

  // Cozy front-left recessed porch & grand arched door
  const px = -0.62;
  const porchW = 1.24;
  const porchD = 0.72;
  const porchZ = md / 2 + porchD / 2;

  const deck = makeScaledBox(porchW, plinthH + 0.65, porchD, mats.stoneDark, 1.2, 1.2);
  deck.position.set(px, plinthH - (plinthH + 0.65) / 2, porchZ);
  house.add(deck);

  // Two dark timber porch posts with diagonal knee braces
  for (const sx of [-1, 1]) {
    const postX = px + sx * (porchW / 2 - 0.1);
    const post = makeScaledBox(0.09, lowerH + 0.14, 0.09, mats.woodDark, 1.0, 1.0);
    post.position.set(postX, plinthH + (lowerH + 0.14) / 2, md / 2 + porchD - 0.1);
    house.add(post);

    const brace = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.055), mats.woodDark), true, true);
    brace.rotation.z = sx * 0.68;
    brace.position.set(postX - sx * 0.1, plinthH + lowerH + 0.01, md / 2 + porchD - 0.1);
    house.add(brace);
  }

  // Grand arched front door + Christmas wreath
  const door = createArchedDoor(0.56, 0.84, mats, flickerList, rng, {
    frameMat: mats.woodDark,
    doorMat: mats.woodDark,
    hasWreath: true,
    bowMat: mats.berryRed,
  });
  door.position.set(px, plinthH, md / 2);
  house.add(door);

  // Porch steps
  const steps = createPorchSteps(0.76, 3, plinthH, md / 2 + porchD, mats);
  steps.position.x = px;
  house.add(steps);

  // Hanging porch lantern glowing warmly
  const porchLantern = createLantern(mats, glowList, 0.95, 0.12);
  porchLantern.position.set(px - 0.36, plinthH + lowerH + 0.08, md / 2 + porchD - 0.14);
  house.add(porchLantern);

  // Second-story overhanging timber BALCONY with snow railing!
  const balW = 1.18;
  const balD = 0.62;
  const balY = plinthH + lowerH + 0.05;
  const balZ = md / 2 + balD / 2;
  const balDeck = makeScaledBox(balW, 0.085, balD, mats.woodDark, 1.3, 1.0);
  balDeck.position.set(px, balY, balZ);
  house.add(balDeck);

  const railH = 0.32;
  const topRailF = makeScaledBox(balW + 0.06, 0.055, 0.065, mats.woodDark, 1.2, 1.0);
  topRailF.position.set(px, balY + railH, md / 2 + balD - 0.04);
  house.add(topRailF);
  const railSnow = createSnowPillow(balW + 0.04, 0.042, 0.64, mats.snow, rng);
  railSnow.position.set(px, balY + railH + 0.042, md / 2 + balD - 0.04);
  house.add(railSnow);

  for (let i = 0; i <= 6; i++) {
    const bx = px - balW / 2 + 0.06 + (i / 6) * (balW - 0.12);
    const baluster = new THREE.Mesh(new THREE.BoxGeometry(0.036, railH, 0.036), mats.woodDark);
    baluster.position.set(bx, balY + railH / 2, md / 2 + balD - 0.04);
    house.add(baluster);
  }
  const sideRailL = makeScaledBox(0.06, 0.055, balD, mats.woodDark, 1.0, 1.0);
  sideRailL.position.set(px - balW / 2 + 0.03, balY + railH, balZ);
  house.add(sideRailL);
  const sideSnowL = createSnowPillow(balD, 0.038, 0.62, mats.snow, rng);
  sideSnowL.rotation.y = Math.PI / 2;
  sideSnowL.position.set(px - balW / 2 + 0.03, balY + railH + 0.038, balZ);
  house.add(sideSnowL);

  // Balcony warm French double window
  const balWin = createWindow(0.62, 0.62, mats, flickerList, rng, {
    shutterMat: mats.shutterRed,
    useAlt: true,
    intensity: 1.82,
    glowScale: 1.15,
    glowOpacity: 0.28,
  });
  balWin.position.set(px, balY + 0.42, md / 2 + 0.04);
  house.add(balWin);

  // Cute dormer window nestled into main front roof slope
  const dormer = createDormer(0.68, 0.62, 0.44, 0.34, mats, flickerList, rng, {
    wallMat: mats.woodLog,
    trimMat: mats.woodDark,
    shutterMat: mats.shutterGreen,
  });
  dormer.position.set(-0.56, topY + 0.28, md / 2 - 0.12);
  house.add(dormer);

  // Side & rear windows so 360° orbit always delights!
  const leftGroundWin = createWindow(0.46, 0.44, mats, flickerList, rng, { shutterMat: mats.shutterGreen });
  leftGroundWin.rotation.y = -Math.PI / 2;
  leftGroundWin.position.set(-mw / 2, plinthH + 0.42, 0.05);
  house.add(leftGroundWin);

  const leftUpperWin = createWindow(0.44, 0.44, mats, flickerList, rng, { shutterMat: mats.shutterRed, useAlt: true });
  leftUpperWin.rotation.y = -Math.PI / 2;
  leftUpperWin.position.set(-mw / 2 - 0.04, plinthH + lowerH + upperH * 0.5, 0.05);
  house.add(leftUpperWin);

  const rightUpperWin = createWindow(0.46, 0.44, mats, flickerList, rng, { shutterMat: mats.shutterGreen });
  rightUpperWin.rotation.y = Math.PI / 2;
  rightUpperWin.position.set(mw / 2 + 0.04, plinthH + lowerH + upperH * 0.5, -0.2);
  house.add(rightUpperWin);

  const backWin1 = createWindow(0.5, 0.46, mats, flickerList, rng, { useAlt: true, glowScale: 0.9 });
  backWin1.rotation.y = Math.PI;
  backWin1.position.set(-0.58, plinthH + lowerH + upperH * 0.48, -md / 2 - 0.04);
  house.add(backWin1);

  const backWin2 = createWindow(0.48, 0.44, mats, flickerList, rng, { glowScale: 0.85 });
  backWin2.rotation.y = Math.PI;
  backWin2.position.set(0.65, plinthH + 0.44, -md / 2);
  house.add(backWin2);

  // SIGNATURE MINI BELL TURRET / CUPOLA perched gracefully on the left ridge!
  const turret = new THREE.Group();
  turret.position.set(-0.68, topY + 0.86, 0.0);

  const tBase = makeScaledBox(0.68, 0.36, 0.68, mats.woodDark, 1.0, 1.0);
  tBase.position.y = 0.14;
  turret.add(tBase);

  const tDeck = addShadowFlags(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.08, 8), mats.woodDark), true, true);
  tDeck.position.y = 0.35;
  turret.add(tDeck);

  // Belfry open timber posts
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = addShadowFlags(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.56, 6), mats.woodDark), true, true);
    p.position.set(Math.cos(a) * 0.31, 0.66, Math.sin(a) * 0.31);
    turret.add(p);
  }

  // Glowing warm lantern core tucked inside belfry behind tiny golden bell
  const belfryCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10), mats.lanternCore.clone());
  belfryCore.position.y = 0.7;
  turret.add(belfryCore);
  const belfryGlow = makeGlowSprite(mats.glowTex, 0xffc86b, 1.25, 0.36);
  belfryGlow.position.y = 0.68;
  turret.add(belfryGlow);
  glowList.push({ coreMat: belfryCore.material, sprite: belfryGlow, baseOpacity: 0.36, phase: 1.1 });

  // Cute hanging golden miniature bell
  const bell = addShadowFlags(new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 12, 1, true), mats.brass), true, false);
  bell.position.y = 0.61;
  turret.add(bell);
  const bellClapper = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), mats.brass);
  bellClapper.position.y = 0.51;
  turret.add(bellClapper);

  // Steep octagonal spire + fluffy snow skirt + golden finial!
  const spire = addShadowFlags(new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.88, 8), mats.copperAged), true, true);
  spire.position.y = 1.36;
  turret.add(spire);
  const spireSnow = addShadowFlags(new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.48, 8), mats.snow), true, true);
  spireSnow.position.y = 1.58;
  turret.add(spireSnow);
  const spireRim = addShadowFlags(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 7, 14), mats.snow), true, true);
  spireRim.rotation.x = Math.PI / 2;
  spireRim.position.y = 0.96;
  turret.add(spireRim);
  const finialStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.24, 6), mats.brass);
  finialStem.position.y = 1.9;
  turret.add(finialStem);
  const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), mats.brass);
  finialBall.position.y = 1.88;
  turret.add(finialBall);

  house.add(turret);

  // Tall stone chimney rising past back-right ridge
  const chim = createChimney(0.48, 0.48, 2.05, mats, rng, { fluePot: false });
  chim.group.position.set(0.92, topY - 0.5, -0.58);
  house.add(chim.group);

  // Soft snow-drift skirt around base
  house.add(createSnowSkirt(mw + 0.15, md + 0.25, plinthH - 0.36, mats, rng));

  // Draped fairy lights tracing balcony, main front eave & cross-wing gable!
  addFairyStrand(
    makeCatenaryPoints(
      new THREE.Vector3(-mw / 2 - 0.25, topY - 0.04, md / 2 + 0.3),
      new THREE.Vector3(0.05, topY - 0.04, md / 2 + 0.3),
      0.13,
      12
    ),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.22
  );
  addFairyStrand(
    makeCatenaryPoints(
      new THREE.Vector3(px - balW / 2 + 0.04, balY + railH - 0.02, md / 2 + balD + 0.02),
      new THREE.Vector3(px + balW / 2 - 0.04, balY + railH - 0.02, md / 2 + balD + 0.02),
      0.11,
      10
    ),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.19
  );
  addFairyStrand(
    makeCatenaryPoints(wingRoof.frontLeft.clone().add(new THREE.Vector3(0, wingTop, 0)), wingRoof.frontPeak.clone().add(new THREE.Vector3(0, wingTop, 0)), 0.06, 8),
    wingGroup,
    mats.wire,
    bulbCollector,
    rng,
    0.2
  );
  addFairyStrand(
    makeCatenaryPoints(wingRoof.frontPeak.clone().add(new THREE.Vector3(0, wingTop, 0)), wingRoof.frontRight.clone().add(new THREE.Vector3(0, wingTop, 0)), 0.06, 8),
    wingGroup,
    mats.wire,
    bulbCollector,
    rng,
    0.2
  );

  return {
    group: house,
    chimneyLocal: { obj: chim.group, pos: chim.topLocal, rate: 1.25 },
    windowLightLocals: [
      new THREE.Vector3(px, plinthH + lowerH + 0.45, md / 2 + 0.5),
      new THREE.Vector3(wx, plinthH + 0.5, wz + wd / 2 + 0.4),
    ],
  };
}

/* ============================================================================
 * 2. COZY RED NORDIC TIMBER COTTAGE (4.8, -3.6)
 * ============================================================================ */
function buildRedNordicCottage(mats, ctx) {
  const { flickerList, glowList, bulbCollector, icicleCollector, rng } = ctx;
  const house = new THREE.Group();
  house.name = 'red_nordic_cottage';

  const w = 2.3;
  const d = 1.82;
  const plinthH = 0.36;
  const wallH = 1.36;
  const topY = plinthH + wallH;

  addFoundation(house, w, d, ctx.foundationDepth, mats, plinthH);

  // Red Nordic painted wood body
  const body = makeScaledBox(w, wallH, d, mats.woodRed, 1.45, 1.35);
  body.position.y = plinthH + wallH / 2;
  house.add(body);

  // Crisp Scandinavian cream corner trim boards
  const trimGeo = new THREE.BoxGeometry(0.11, wallH + 0.02, 0.11);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const t = addShadowFlags(new THREE.Mesh(trimGeo, mats.creamTrim), true, true);
      t.position.set(sx * (w / 2 + 0.01), plinthH + wallH / 2, sz * (d / 2 + 0.01));
      house.add(t);
    }
  }

  // Steep Nordic gable roof facing front (+Z)
  const roof = createPitchedRoof(w, d, 1.36, mats, rng, {
    wallMat: mats.woodRed,
    trimMat: mats.creamTrim,
    overhangX: 0.3,
    overhangZ: 0.28,
    snowThickness: 0.155,
    ridgeAxis: 'z',
    icicleList: icicleCollector,
    icicleTargetParent: house,
    icicleDensity: 0.34,
  });
  roof.group.position.y = topY;
  house.add(roof.group);

  // Arched front door offset slightly left + peaked cozy mini porch
  const doorX = -0.44;
  const door = createArchedDoor(0.54, 0.84, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    doorMat: mats.woodDark,
    hasWreath: true,
    bowMat: mats.ribbonGold,
  });
  door.position.set(doorX, plinthH, d / 2);
  house.add(door);

  // Porch deck + peaked awning + posts + lantern
  const porchW = 1.02;
  const porchD = 0.62;
  const deck = makeScaledBox(porchW, plinthH + 0.65, porchD, mats.stoneDark, 1.2, 1.2);
  deck.position.set(doorX, plinthH - (plinthH + 0.65) / 2, d / 2 + porchD / 2);
  house.add(deck);

  for (const sx of [-1, 1]) {
    const post = makeScaledBox(0.08, 0.92, 0.08, mats.creamTrim, 1.0, 1.0);
    post.position.set(doorX + sx * (porchW / 2 - 0.08), plinthH + 0.46, d / 2 + porchD - 0.08);
    house.add(post);
  }
  const porchRoof = createPitchedRoof(porchW + 0.08, porchD + 0.08, 0.34, mats, rng, {
    wallMat: mats.creamTrim,
    trimMat: mats.creamTrim,
    overhangX: 0.14,
    overhangZ: 0.14,
    snowThickness: 0.09,
    scallops: false,
  });
  porchRoof.group.position.set(doorX, plinthH + 0.92, d / 2 + porchD / 2);
  house.add(porchRoof.group);

  const pSteps = createPorchSteps(0.72, 2, plinthH, d / 2 + porchD, mats);
  pSteps.position.x = doorX;
  house.add(pSteps);

  const pLantern = createLantern(mats, glowList, 0.9, 0.1);
  pLantern.position.set(doorX + 0.32, plinthH + 0.9, d / 2 + porchD - 0.12);
  house.add(pLantern);

  // Glowing double cottage window beside the porch (paired mullions + snowy planter boxes)
  const dblWinL = createWindow(0.38, 0.56, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    shutterMat: null,
    windowBox: true,
    useAlt: false,
    intensity: 1.8,
    glowScale: 1.05,
  });
  dblWinL.position.set(0.36, plinthH + 0.68, d / 2);
  house.add(dblWinL);

  const dblWinR = createWindow(0.38, 0.56, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    shutterMat: null,
    windowBox: true,
    useAlt: true,
    intensity: 1.72,
    glowScale: 0.95,
  });
  dblWinR.position.set(0.84, plinthH + 0.68, d / 2);
  house.add(dblWinR);

  // Cute glowing attic gable window
  const atticWin = createWindow(0.46, 0.44, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    useAlt: true,
    intensity: 1.78,
    glowScale: 1.0,
    glowOpacity: 0.26,
  });
  atticWin.position.set(0, topY + 0.48, d / 2);
  house.add(atticWin);

  // Side & back windows
  for (const sx of [-1, 1]) {
    const sw = createWindow(0.52, 0.48, mats, flickerList, rng, {
      frameMat: mats.creamTrim,
      shutterMat: mats.shutterCream,
      windowBox: true,
      useAlt: sx > 0,
      glowScale: 0.9,
    });
    sw.rotation.y = sx * (Math.PI / 2);
    sw.position.set(sx * (w / 2), plinthH + 0.66, 0.08);
    house.add(sw);
  }
  const backWin = createWindow(0.48, 0.44, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    useAlt: true,
    glowScale: 0.85,
  });
  backWin.rotation.y = Math.PI;
  backWin.position.set(0, topY + 0.45, -d / 2);
  house.add(backWin);

  // Stone chimney with subtle terracotta pot
  const chim = createChimney(0.42, 0.42, 1.55, mats, rng, { fluePot: true });
  chim.group.position.set(0.55, topY + 0.02, -0.38);
  house.add(chim.group);

  // Snow-drift skirt
  house.add(createSnowSkirt(w + 0.14, d + 0.18, plinthH - 0.3, mats, rng));

  // Fairy lights draped along the front gable peak and porch eave
  const rBase = new THREE.Vector3(0, topY, 0);
  addFairyStrand(
    makeCatenaryPoints(roof.frontLeft.clone().add(rBase), roof.frontPeak.clone().add(rBase), 0.07, 10),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.2
  );
  addFairyStrand(
    makeCatenaryPoints(roof.frontPeak.clone().add(rBase), roof.frontRight.clone().add(rBase), 0.07, 10),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.2
  );
  addFairyStrand(
    makeCatenaryPoints(
      new THREE.Vector3(doorX - porchW / 2 - 0.06, plinthH + 0.88, d / 2 + porchD + 0.1),
      new THREE.Vector3(doorX + porchW / 2 + 0.06, plinthH + 0.88, d / 2 + porchD + 0.1),
      0.08,
      8
    ),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.18
  );

  return {
    group: house,
    chimneyLocal: { obj: chim.group, pos: chim.topLocal, rate: 1.0 },
    windowLightLocals: [
      new THREE.Vector3(0.55, plinthH + 0.68, d / 2 + 0.45),
      new THREE.Vector3(doorX, plinthH + 0.6, d / 2 + 0.72),
    ],
  };
}

/* ============================================================================
 * 3. NORDIC BLUE-SLATE COTTAGE (-6.8, 1.6)
 * ============================================================================ */
function buildBlueNordicCottage(mats, ctx) {
  const { flickerList, glowList, bulbCollector, icicleCollector, rng } = ctx;
  const house = new THREE.Group();
  house.name = 'blue_nordic_cottage';

  const w = 2.12;
  const d = 1.72;
  const plinthH = 0.34;
  const wallH = 1.3;
  const topY = plinthH + wallH;

  addFoundation(house, w, d, ctx.foundationDepth, mats, plinthH);

  // Cool powdery Nordic blue wood body
  const body = makeScaledBox(w, wallH, d, mats.woodBlue, 1.45, 1.3);
  body.position.y = plinthH + wallH / 2;
  house.add(body);

  // Cream corner trims
  const trimGeo = new THREE.BoxGeometry(0.1, wallH + 0.02, 0.1);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const t = addShadowFlags(new THREE.Mesh(trimGeo, mats.creamTrim), true, true);
      t.position.set(sx * (w / 2 + 0.01), plinthH + wallH / 2, sz * (d / 2 + 0.01));
      house.add(t);
    }
  }

  // Main gable roof
  const roof = createPitchedRoof(w, d, 1.18, mats, rng, {
    wallMat: mats.woodBlue,
    trimMat: mats.creamTrim,
    overhangX: 0.28,
    overhangZ: 0.26,
    snowThickness: 0.145,
    ridgeAxis: 'z',
    icicleList: icicleCollector,
    icicleTargetParent: house,
    icicleDensity: 0.36,
  });
  roof.group.position.y = topY;
  house.add(roof.group);

  // CUTE SIDE LEAN-TO WOODSHED stocked with tiny stacked firewood logs!
  const shed = new THREE.Group();
  const shedW = 0.78;
  const shedD = 1.24;
  shed.position.set(-w / 2 - shedW / 2, 0, -0.05);

  const shedDeck = makeScaledBox(shedW + 0.08, plinthH + 0.5, shedD + 0.08, mats.stoneDark, 1.2, 1.0);
  shedDeck.position.y = plinthH - (plinthH + 0.5) / 2;
  shed.add(shedDeck);

  // Lean-to sloped shingle + thick snow roof
  const shedAngle = 0.42;
  const sRoofLen = shedW / Math.cos(shedAngle) + 0.22;
  const sDeck = makeScaledBox(sRoofLen, 0.075, shedD + 0.24, mats.roofShingle, 1.1, 1.1);
  sDeck.rotation.z = shedAngle;
  sDeck.position.set(0.02, plinthH + 0.88, 0);
  shed.add(sDeck);
  const sSnow = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(sRoofLen + 0.06, 0.11, shedD + 0.28), mats.snow), true, true);
  sSnow.rotation.z = shedAngle;
  sSnow.position.set(0.0, plinthH + 0.96, 0);
  shed.add(sSnow);

  // Timber support posts on outer edge of shed
  for (const sz of [-1, 1]) {
    const post = makeScaledBox(0.075, 0.76, 0.075, mats.woodDark, 1.0, 1.0);
    post.position.set(-shedW / 2 + 0.08, plinthH + 0.38, sz * (shedD / 2 - 0.08));
    shed.add(post);
  }
  // Stacked cozy firewood logs inside the woodshed
  const logGeo = new THREE.CylinderGeometry(0.052, 0.054, shedW * 0.72, 7);
  logGeo.rotateZ(Math.PI / 2);
  const logMats = [mats.woodDark, mats.logEnd, mats.logEnd];
  for (let row = 0; row < 4; row++) {
    const cols = row === 3 ? 6 : 7;
    for (let c = 0; c < cols; c++) {
      const log = new THREE.Mesh(logGeo, logMats);
      log.position.set(
        0.04 + (rng() - 0.5) * 0.04,
        plinthH + 0.055 + row * 0.095,
        -shedD * 0.38 + c * 0.118 + (row % 2) * 0.05
      );
      shed.add(log);
    }
  }
  house.add(shed);

  // Arched front door + festive wreath + slanted snow porch awning
  const doorX = -0.32;
  const door = createArchedDoor(0.52, 0.82, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    doorMat: mats.woodDark,
    hasWreath: true,
    bowMat: mats.berryRed,
  });
  door.position.set(doorX, plinthH, d / 2);
  house.add(door);

  const awnW = 0.96;
  const awnD = 0.56;
  const awnDeck = makeScaledBox(awnW, plinthH + 0.55, awnD, mats.stoneDark, 1.1, 1.0);
  awnDeck.position.set(doorX, plinthH - (plinthH + 0.55) / 2, d / 2 + awnD / 2);
  house.add(awnDeck);
  for (const sx of [-1, 1]) {
    const post = makeScaledBox(0.075, 0.84, 0.075, mats.creamTrim, 1.0, 1.0);
    post.position.set(doorX + sx * (awnW / 2 - 0.07), plinthH + 0.42, d / 2 + awnD - 0.07);
    house.add(post);
  }
  const awnRoof = makeScaledBox(awnW + 0.14, 0.075, awnD + 0.16, mats.roofShingle, 1.1, 1.1);
  awnRoof.rotation.x = 0.38;
  awnRoof.position.set(doorX, plinthH + 0.94, d / 2 + awnD / 2);
  house.add(awnRoof);
  const awnSnow = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(awnW + 0.18, 0.11, awnD + 0.2), mats.snow), true, true);
  awnSnow.rotation.x = 0.38;
  awnSnow.position.set(doorX, plinthH + 1.01, d / 2 + awnD / 2 + 0.02);
  house.add(awnSnow);

  const steps = createPorchSteps(0.68, 2, plinthH, d / 2 + awnD, mats);
  steps.position.x = doorX;
  house.add(steps);

  const lantern = createLantern(mats, glowList, 0.88, 0.1);
  lantern.position.set(doorX + 0.31, plinthH + 0.82, d / 2 + awnD - 0.1);
  house.add(lantern);

  // Cute round attic porthole window under the gable peak!
  const roundWin = createRoundWindow(0.24, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    intensity: 1.82,
    glowScale: 1.15,
  });
  roundWin.position.set(0, topY + 0.46, d / 2);
  house.add(roundWin);

  // Warm golden front window contrasting against the powdery blue siding
  const frontWin = createWindow(0.56, 0.56, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    shutterMat: mats.shutterCream,
    windowBox: true,
    useAlt: false,
    intensity: 1.84,
    glowScale: 1.18,
    glowOpacity: 0.3,
  });
  frontWin.position.set(0.52, plinthH + 0.64, d / 2);
  house.add(frontWin);

  // Right side & back windows
  const rightWin = createWindow(0.52, 0.48, mats, flickerList, rng, {
    frameMat: mats.creamTrim,
    shutterMat: mats.shutterBlue,
    useAlt: true,
    glowScale: 0.9,
  });
  rightWin.rotation.y = Math.PI / 2;
  rightWin.position.set(w / 2, plinthH + 0.64, 0);
  house.add(rightWin);

  const backWin = createRoundWindow(0.2, mats, flickerList, rng, { frameMat: mats.creamTrim, intensity: 1.72 });
  backWin.rotation.y = Math.PI;
  backWin.position.set(0, topY + 0.42, -d / 2);
  house.add(backWin);

  // Chimney
  const chim = createChimney(0.4, 0.4, 1.48, mats, rng, { fluePot: false });
  chim.group.position.set(0.54, topY - 0.04, -0.34);
  house.add(chim.group);

  house.add(createSnowSkirt(w + 0.14, d + 0.16, plinthH - 0.28, mats, rng));

  // Fairy lights draped along gable & porch awning
  const rBase = new THREE.Vector3(0, topY, 0);
  addFairyStrand(
    makeCatenaryPoints(roof.frontLeft.clone().add(rBase), roof.frontPeak.clone().add(rBase), 0.07, 9),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.2
  );
  addFairyStrand(
    makeCatenaryPoints(roof.frontPeak.clone().add(rBase), roof.frontRight.clone().add(rBase), 0.07, 9),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.2
  );
  addFairyStrand(
    makeCatenaryPoints(
      new THREE.Vector3(doorX - awnW / 2 - 0.05, plinthH + 0.84, d / 2 + awnD + 0.06),
      new THREE.Vector3(doorX + awnW / 2 + 0.05, plinthH + 0.84, d / 2 + awnD + 0.06),
      0.08,
      8
    ),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.18
  );

  return {
    group: house,
    chimneyLocal: { obj: chim.group, pos: chim.topLocal, rate: 0.95 },
    windowLightLocals: [new THREE.Vector3(0.52, plinthH + 0.64, d / 2 + 0.45)],
  };
}

/* ============================================================================
 * 4. WARM CREAM & STONE BAKER'S COTTAGE (7.4, 1.8)
 * ============================================================================ */
function buildBakersCottage(mats, ctx) {
  const { flickerList, glowList, bulbCollector, icicleCollector, rng } = ctx;
  const house = new THREE.Group();
  house.name = 'bakers_cottage';

  const w = 2.34;
  const d = 1.84;
  const plinthH = 0.36;
  const lowerH = 0.62;
  const upperH = 0.82;
  const wallH = lowerH + upperH;
  const topY = plinthH + wallH;

  addFoundation(house, w, d, ctx.foundationDepth, mats, plinthH);

  // Sturdy stone base dado + warm cream plaster upper story
  const stoneBase = makeScaledBox(w + 0.05, lowerH, d + 0.05, mats.stone, 1.35, 1.15);
  stoneBase.position.y = plinthH + lowerH / 2;
  house.add(stoneBase);

  const upperBody = makeScaledBox(w, upperH, d, mats.plasterWarm, 1.5, 1.25);
  upperBody.position.y = plinthH + lowerH + upperH / 2;
  house.add(upperBody);

  // Half-timber framing strips (cozy storybook Tudor-bakery charm!)
  const belt = makeScaledBox(w + 0.14, 0.08, d + 0.14, mats.woodDark, 1.4, 1.0);
  belt.position.y = plinthH + lowerH;
  house.add(belt);
  const pilGeo = new THREE.BoxGeometry(0.1, upperH + 0.04, 0.1);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = addShadowFlags(new THREE.Mesh(pilGeo, mats.woodDark), true, true);
      p.position.set(sx * (w / 2 + 0.01), plinthH + lowerH + upperH / 2, sz * (d / 2 + 0.01));
      house.add(p);
    }
  }

  // Broad pitched roof (ridge along X so dormer faces the pond & square!)
  const roof = createPitchedRoof(w, d, 1.16, mats, rng, {
    wallMat: mats.plasterWarm,
    trimMat: mats.woodDark,
    overhangX: 0.3,
    overhangZ: 0.28,
    snowThickness: 0.155,
    ridgeAxis: 'x',
    icicleList: icicleCollector,
    icicleTargetParent: house,
    icicleDensity: 0.35,
  });
  roof.group.position.y = topY;
  house.add(roof.group);

  // Cute bakery dormer perched on the front roof slope
  const dormer = createDormer(0.68, 0.62, 0.44, 0.34, mats, flickerList, rng, {
    wallMat: mats.plasterWarm,
    trimMat: mats.woodDark,
    shutterMat: mats.shutterRed,
  });
  dormer.position.set(0.45, topY + 0.26, d / 2 - 0.12);
  house.add(dormer);

  // SIGNATURE PROTRUDING BAY WINDOW spilling warm golden amber glow!
  const bay = new THREE.Group();
  const bx = -0.48;
  bay.position.set(bx, plinthH, d / 2);

  // Stone base under bay window
  const bayBase = addShadowFlags(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.4 + 0.65, 6), mats.stone), true, true);
  bayBase.rotation.y = Math.PI / 6;
  bayBase.scale.set(1.18, 1.0, 0.85);
  bayBase.position.set(0, 0.4 - (0.4 + 0.65) / 2, 0.16);
  bay.add(bayBase);

  // Three-facet angled glowing bay window alcove
  const bayMid = addShadowFlags(new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.68, 6), mats.woodDark), true, true);
  bayMid.rotation.y = Math.PI / 6;
  bayMid.scale.set(1.18, 1.0, 0.82);
  bayMid.position.set(0, 0.72, 0.16);
  bay.add(bayMid);

  const bayPaneMat = makeWindowMat(mats, flickerList, rng, true, 1.88);
  const centerPane = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.52), bayPaneMat);
  centerPane.position.set(0, 0.73, 0.515);
  bay.add(centerPane);
  for (const sx of [-1, 1]) {
    const sidePane = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.52), bayPaneMat);
    sidePane.position.set(sx * 0.437, 0.73, 0.366);
    sidePane.rotation.y = sx * 0.948;
    bay.add(sidePane);
  }
  const bayHalo = makeGlowSprite(mats.glowTex, 0xffbe5c, 1.48, 0.32);
  bayHalo.position.set(0, 0.74, 0.68);
  bay.add(bayHalo);

  // Mini snow-capped bay roof
  const bayRoof = addShadowFlags(new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.34, 6), mats.roofShingle), true, true);
  bayRoof.rotation.y = Math.PI / 6;
  bayRoof.scale.set(1.15, 1.0, 0.85);
  bayRoof.position.set(0, 1.21, 0.16);
  bay.add(bayRoof);
  const baySnow = addShadowFlags(new THREE.Mesh(new THREE.ConeGeometry(0.64, 0.24, 6), mats.snow), true, true);
  baySnow.rotation.y = Math.PI / 6;
  baySnow.scale.set(1.17, 1.0, 0.87);
  baySnow.position.set(0, 1.27, 0.16);
  bay.add(baySnow);

  house.add(bay);

  // Arched bakery front door with wreath & big bold red bow
  const doorX = 0.58;
  const door = createArchedDoor(0.54, 0.84, mats, flickerList, rng, {
    frameMat: mats.woodDark,
    doorMat: mats.woodDark,
    hasWreath: true,
    bowMat: mats.berryRed,
  });
  door.position.set(doorX, plinthH, d / 2 + 0.02);
  house.add(door);

  // Cozy bakery stoop + steps + hanging wrought-iron sign & glowing lantern!
  const stoop = makeScaledBox(0.86, plinthH + 0.55, 0.52, mats.stoneDark, 1.2, 1.1);
  stoop.position.set(doorX, plinthH - (plinthH + 0.55) / 2, d / 2 + 0.26);
  house.add(stoop);
  const steps = createPorchSteps(0.68, 2, plinthH, d / 2 + 0.52, mats);
  steps.position.x = doorX;
  house.add(steps);

  // Small protective canopy overhang above door
  const canopy = makeScaledBox(0.92, 0.07, 0.54, mats.roofShingle, 1.1, 1.0);
  canopy.rotation.x = 0.36;
  canopy.position.set(doorX, plinthH + 0.98, d / 2 + 0.24);
  house.add(canopy);
  const canopySnow = addShadowFlags(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.095, 0.58), mats.snow), true, true);
  canopySnow.rotation.x = 0.36;
  canopySnow.position.set(doorX, plinthH + 1.04, d / 2 + 0.26);
  house.add(canopySnow);

  const lantern = createLantern(mats, glowList, 0.88, 0.1);
  lantern.position.set(doorX + 0.36, plinthH + 0.88, d / 2 + 0.42);
  house.add(lantern);

  // Side windows with painted shutters
  const leftWin = createWindow(0.46, 0.46, mats, flickerList, rng, { shutterMat: mats.shutterRed, useAlt: true });
  leftWin.rotation.y = -Math.PI / 2;
  leftWin.position.set(-w / 2, plinthH + lowerH + 0.42, 0);
  house.add(leftWin);

  const rightWin = createWindow(0.46, 0.46, mats, flickerList, rng, { shutterMat: mats.shutterRed });
  rightWin.rotation.y = Math.PI / 2;
  rightWin.position.set(w / 2, plinthH + lowerH + 0.42, 0);
  house.add(rightWin);

  const backWin = createWindow(0.52, 0.48, mats, flickerList, rng, { shutterMat: mats.shutterGreen, useAlt: true });
  backWin.rotation.y = Math.PI;
  backWin.position.set(0, plinthH + lowerH + 0.42, -d / 2);
  house.add(backWin);

  // Stout chunky stone baker's chimney with terracotta flue pot!
  const chim = createChimney(0.56, 0.56, 1.72, mats, rng, { fluePot: true });
  chim.group.position.set(-0.78, topY - 0.18, -0.45);
  house.add(chim.group);

  house.add(createSnowSkirt(w + 0.16, d + 0.18, plinthH - 0.3, mats, rng));

  // Draped fairy lights along front eave & across bay roof!
  addFairyStrand(
    makeCatenaryPoints(
      new THREE.Vector3(-w / 2 - 0.24, topY - 0.04, d / 2 + 0.28),
      new THREE.Vector3(w / 2 + 0.24, topY - 0.04, d / 2 + 0.28),
      0.13,
      14
    ),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.22
  );
  addFairyStrand(
    makeCatenaryPoints(
      new THREE.Vector3(bx - 0.48, plinthH + 1.12, d / 2 + 0.48),
      new THREE.Vector3(bx + 0.48, plinthH + 1.12, d / 2 + 0.48),
      0.08,
      8
    ),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.19
  );

  return {
    group: house,
    chimneyLocal: { obj: chim.group, pos: chim.topLocal, rate: 1.35 },
    windowLightLocals: [new THREE.Vector3(bx, plinthH + 0.72, d / 2 + 0.75)],
  };
}

/* ============================================================================
 * 5. TINY ELEVATED HILLSIDE A-FRAME LOG CABIN (0.6, -7.8)
 * ============================================================================ */
function buildHillsideCabin(mats, ctx) {
  const { flickerList, glowList, bulbCollector, icicleCollector, rng } = ctx;
  const house = new THREE.Group();
  house.name = 'hillside_aframe_cabin';

  const w = 1.92;
  const d = 1.92;
  const plinthH = 0.34;
  const kneeWallH = 0.42;
  const roofH = 2.08;

  addFoundation(house, w, d + 0.35, ctx.foundationDepth, mats, plinthH);
  // Nudge foundation slightly forward to support porch deck
  house.children[house.children.length - 1].position.z = 0.12;
  house.children[house.children.length - 2].position.z = 0.12;

  // Low rustic log cabin base enclosing the interior (leaving recessed porch clear!)
  const enclosedD = d - 0.32;
  const enclosedCenterZ = -0.16;
  const baseLogs = makeScaledBox(w, kneeWallH, enclosedD, mats.woodLog, 1.35, 0.8);
  baseLogs.position.set(0, plinthH + kneeWallH / 2, enclosedCenterZ);
  house.add(baseLogs);

  const logEndGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.24, 7);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const zCorner = sz < 0 ? enclosedCenterZ - enclosedD / 2 + 0.06 : enclosedCenterZ + enclosedD / 2 - 0.06;
      for (let r = 0; r < 3; r++) {
        const ly = plinthH + 0.09 + r * 0.12;
        const lxEnd = new THREE.Mesh(logEndGeo, [mats.woodDark, mats.logEnd, mats.logEnd]);
        lxEnd.rotation.z = Math.PI / 2;
        lxEnd.position.set(sx * (w / 2 + 0.06), ly, zCorner);
        house.add(lxEnd);
        const lzEnd = new THREE.Mesh(logEndGeo, [mats.woodDark, mats.logEnd, mats.logEnd]);
        lzEnd.rotation.x = Math.PI / 2;
        lzEnd.position.set(sx * (w / 2 - 0.06), ly, zCorner + sz * 0.12);
        house.add(lzEnd);
      }
    }
  }

  // Deep dramatic A-frame snowy roof overhanging a recessed front porch!
  const aRoof = createPitchedRoof(w, d + 0.32, roofH, mats, rng, {
    wallMat: mats.woodLog,
    trimMat: mats.woodDark,
    overhangX: 0.36,
    overhangZ: 0.34,
    snowThickness: 0.16,
    ridgeAxis: 'z',
    includeGables: false,
    icicleList: icicleCollector,
    icicleTargetParent: house,
    icicleDensity: 0.36,
    icicleScale: 0.92,
  });
  aRoof.group.position.set(0, plinthH + kneeWallH - 0.02, 0.14);
  house.add(aRoof.group);

  // Recessed front & back log gable walls (leaving a cozy sheltered porch at +Z!)
  const frontGableZ = d / 2 - 0.34;
  const frontGable = makeGableWall(w, roofH - 0.04, 0.16, mats.woodLog, 1.35);
  frontGable.position.set(0, plinthH + kneeWallH, frontGableZ);
  house.add(frontGable);

  const backGable = makeGableWall(w, roofH - 0.04, 0.16, mats.woodLog, 1.35);
  backGable.position.set(0, plinthH + kneeWallH, -d / 2 + 0.08);
  house.add(backGable);

  // Front porch deck & railing tucked under the A-frame overhang
  const porchFloor = makeScaledBox(w - 0.06, 0.14, 0.56, mats.woodDark, 1.2, 1.0);
  porchFloor.position.set(0, plinthH + 0.01, frontGableZ + 0.3);
  house.add(porchFloor);

  for (const side of [-1, 1]) {
    const rPost = makeScaledBox(0.07, 0.34, 0.07, mats.woodDark, 1.0, 1.0);
    rPost.position.set(side * 0.78, plinthH + 0.21, frontGableZ + 0.52);
    house.add(rPost);
    const rail = makeScaledBox(0.46, 0.048, 0.055, mats.woodDark, 1.0, 1.0);
    rail.position.set(side * 0.56, plinthH + 0.34, frontGableZ + 0.52);
    house.add(rail);
  }
  const steps = createPorchSteps(0.66, 2, plinthH + 0.02, frontGableZ + 0.58, mats);
  house.add(steps);

  // Cozy cabin door + mini wreath
  const door = createArchedDoor(0.48, 0.78, mats, flickerList, rng, {
    frameMat: mats.woodDark,
    doorMat: mats.woodDark,
    hasWreath: true,
    bowMat: mats.berryRed,
  });
  door.position.set(-0.26, plinthH + 0.04, frontGableZ + 0.08);
  house.add(door);

  // Small warm front window beside door
  const cabinWin = createWindow(0.38, 0.42, mats, flickerList, rng, {
    frameMat: mats.woodDark,
    useAlt: false,
    intensity: 1.78,
    glowScale: 1.0,
    glowOpacity: 0.26,
  });
  cabinWin.position.set(0.34, plinthH + 0.46, frontGableZ + 0.08);
  house.add(cabinWin);

  // SIGNATURE GLOWING TRIANGULAR LOFT WINDOW high beneath the A-frame peak!
  const loftShape = makeTriangleShape(0.84, 0.72);
  const loftMat = makeWindowMat(mats, flickerList, rng, true, 1.9);
  const loftPane = new THREE.Mesh(new THREE.ShapeGeometry(loftShape), loftMat);
  loftPane.position.set(0, plinthH + kneeWallH + 0.78, frontGableZ + 0.095);
  house.add(loftPane);

  // Dark timber border outlining triangular loft window
  const loftFrameEdges = [
    [new THREE.Vector3(-0.44, 0, 0), new THREE.Vector3(0.44, 0, 0)],
    [new THREE.Vector3(-0.44, 0, 0), new THREE.Vector3(0, 0.74, 0)],
    [new THREE.Vector3(0.44, 0, 0), new THREE.Vector3(0, 0.74, 0)],
    [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.72, 0)],
  ];
  for (const [a, b] of loftFrameEdges) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.042, 0.048), mats.woodDark);
    bar.position.set(mid.x, plinthH + kneeWallH + 0.78 + mid.y, frontGableZ + 0.105);
    bar.rotation.z = Math.atan2(dir.y, dir.x);
    house.add(bar);
  }
  const loftHalo = makeGlowSprite(mats.glowTex, 0xffbe5c, 1.38, 0.34);
  loftHalo.position.set(0, plinthH + kneeWallH + 1.05, frontGableZ + 0.32);
  house.add(loftHalo);

  // Cozy hanging porch lantern shining out of the A-frame peak
  const pLantern = createLantern(mats, glowList, 0.9, 0.14);
  pLantern.position.set(0, plinthH + kneeWallH + 0.74, frontGableZ + 0.42);
  house.add(pLantern);

  // Cute round back loft window
  const backLoft = createRoundWindow(0.18, mats, flickerList, rng, { frameMat: mats.woodDark, intensity: 1.72 });
  backLoft.rotation.y = Math.PI;
  backLoft.position.set(0, plinthH + kneeWallH + 0.85, -d / 2);
  house.add(backLoft);

  // Stone chimney poking through right-rear slope of A-frame
  const chim = createChimney(0.38, 0.38, 1.48, mats, rng, { fluePot: false });
  chim.group.position.set(0.46, plinthH + kneeWallH + 0.65, -0.45);
  house.add(chim.group);

  house.add(createSnowSkirt(w + 0.14, d + 0.2, plinthH - 0.28, mats, rng));

  // Sweeping fairy lights up both steep A-frame edges & across the front porch tie beam!
  const aBase = new THREE.Vector3(0, plinthH + kneeWallH - 0.02, 0.14);
  addFairyStrand(
    makeCatenaryPoints(aRoof.frontLeft.clone().add(aBase), aRoof.frontPeak.clone().add(aBase), 0.06, 12),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.22
  );
  addFairyStrand(
    makeCatenaryPoints(aRoof.frontPeak.clone().add(aBase), aRoof.frontRight.clone().add(aBase), 0.06, 12),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.22
  );
  addFairyStrand(
    makeCatenaryPoints(
      new THREE.Vector3(-0.74, plinthH + kneeWallH + 0.68, frontGableZ + 0.5),
      new THREE.Vector3(0.74, plinthH + kneeWallH + 0.68, frontGableZ + 0.5),
      0.1,
      10
    ),
    house,
    mats.wire,
    bulbCollector,
    rng,
    0.2
  );

  return {
    group: house,
    chimneyLocal: { obj: chim.group, pos: chim.topLocal, rate: 0.9 },
    windowLightLocals: [new THREE.Vector3(0, plinthH + kneeWallH + 0.95, frontGableZ + 0.45)],
  };
}

/**
 * Builds the 5 fairy-tale miniature cottages around the square & frozen pond.
 *
 * @param {object} textures - Procedural CanvasTextures from `src/textures.js`
 * @param {function} getTerrainHeight - `(x, z) => y` height function from `src/world/terrain.js`
 * @param {object} [options] - `{ isMobile?: boolean }`
 */
export function createVillage(textures, getTerrainHeight, options = {}) {
  const isMobile = Boolean(options.isMobile);
  const rng = createRng(20270101);
  const mats = createMaterials(textures);

  const group = new THREE.Group();
  group.name = 'winter_village';

  const flickerList = [];
  const glowList = [];
  const bulbCollector = [];
  const icicleCollector = [];

  const specs = [
    {
      name: 'hero_alpine_lodge',
      x: -4.6,
      z: -4.4,
      fx: 0.5,
      fz: 1.0,
      hw: 1.4,
      hd: 1.35,
      builder: buildAlpineLodge,
    },
    {
      name: 'red_nordic_cottage',
      x: 4.8,
      z: -3.6,
      fx: -0.7,
      fz: 1.0,
      hw: 1.25,
      hd: 1.15,
      builder: buildRedNordicCottage,
    },
    {
      name: 'blue_nordic_cottage',
      x: -6.8,
      z: 1.6,
      fx: 1.0,
      fz: 0.2,
      hw: 1.35,
      hd: 1.05,
      builder: buildBlueNordicCottage,
    },
    {
      name: 'bakers_cottage',
      x: 7.4,
      z: 1.8,
      fx: -1.0,
      fz: 0.0,
      hw: 1.28,
      hd: 1.15,
      builder: buildBakersCottage,
    },
    {
      name: 'hillside_aframe_cabin',
      x: 0.6,
      z: -7.8,
      fx: 0.0,
      fz: 1.0,
      hw: 1.08,
      hd: 1.15,
      builder: buildHillsideCabin,
    },
  ];

  const built = [];
  for (const s of specs) {
    const rotY = Math.atan2(s.fx, s.fz);
    const { baseY, foundationDepth } = sampleHouseBase(getTerrainHeight, s.x, s.z, rotY, s.hw, s.hd);
    const result = s.builder(mats, {
      flickerList,
      glowList,
      bulbCollector,
      icicleCollector,
      rng,
      foundationDepth,
    });
    result.group.position.set(s.x, baseY, s.z);
    result.group.rotation.y = rotY;
    group.add(result.group);
    built.push(result);
  }

  // Ensure all matrices are fresh before computing exact world coordinates
  group.updateMatrixWorld(true);

  // Extract world-space chimney tops for curling smoke
  const chimneys = built.map((b) => {
    const pos = b.chimneyLocal.pos.clone().applyMatrix4(b.chimneyLocal.obj.matrixWorld);
    return { position: pos, rate: b.chimneyLocal.rate };
  });

  // Extract world-space warm window anchor coordinates
  const windowLights = [];
  for (const b of built) {
    for (const lp of b.windowLightLocals) {
      windowLights.push(lp.clone().applyMatrix4(b.group.matrixWorld));
    }
  }

  // Batch ALL shimmering icicles across the entire village into a single InstancedMesh
  if (icicleCollector.length > 0) {
    const icicleGeo = new THREE.ConeGeometry(1, 1, 5);
    icicleGeo.rotateX(Math.PI); // tip points downward
    const icicleMesh = new THREE.InstancedMesh(icicleGeo, mats.icicle, icicleCollector.length);
    icicleMesh.name = 'village_icicles';
    icicleMesh.castShadow = false;
    icicleMesh.receiveShadow = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < icicleCollector.length; i++) {
      const ic = icicleCollector[i];
      const worldPos = ic.localPos.clone().applyMatrix4(ic.parent.matrixWorld);
      dummy.position.set(worldPos.x, worldPos.y - ic.len / 2, worldPos.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(ic.rad, ic.len, ic.rad);
      dummy.updateMatrix();
      icicleMesh.setMatrixAt(i, dummy.matrix);
    }
    icicleMesh.instanceMatrix.needsUpdate = true;
    group.add(icicleMesh);
  }

  // Batch ALL draped fairy-light bulbs across the entire village into a single InstancedMesh
  let bulbMesh = null;
  const bulbData = [];
  const tmpColor = new THREE.Color();

  if (bulbCollector.length > 0) {
    const bulbGeo = new THREE.SphereGeometry(0.033, 6, 5);
    const bulbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCollector.length);
    bulbMesh.name = 'village_fairy_lights';
    bulbMesh.castShadow = false;
    bulbMesh.receiveShadow = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < bulbCollector.length; i++) {
      const b = bulbCollector[i];
      const worldPos = b.localPos.clone().applyMatrix4(b.parent.matrixWorld);
      dummy.position.copy(worldPos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      bulbMesh.setMatrixAt(i, dummy.matrix);

      tmpColor.copy(b.color).multiplyScalar(1.65);
      bulbMesh.setColorAt(i, tmpColor);

      bulbData.push({
        baseColor: b.color,
        phase: b.phase,
        speed: b.speed,
      });
    }
    bulbMesh.instanceMatrix.needsUpdate = true;
    if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
    group.add(bulbMesh);
  }

  // Very lean real PointLight budget for warm snow spillover around hero cottages
  const villagePointLights = [];
  if (!isMobile) {
    const lodgeLight = new THREE.PointLight(0xffbe6b, 2.2, 6.2, 1.8);
    const lodgeBasePos = windowLights[0] || new THREE.Vector3(-4.2, 1.9, -2.5);
    lodgeLight.position.copy(lodgeBasePos).add(new THREE.Vector3(0.4, 0.35, 0.55));
    lodgeLight.castShadow = false;
    group.add(lodgeLight);
    villagePointLights.push({ light: lodgeLight, base: 2.2, phase: 0.4 });

    const bakerLight = new THREE.PointLight(0xffb45c, 1.85, 5.6, 1.8);
    const bakerBasePos = windowLights[windowLights.length - 2] || new THREE.Vector3(5.8, 1.6, 1.8);
    bakerLight.position.copy(bakerBasePos).add(new THREE.Vector3(-0.3, 0.25, 0.2));
    bakerLight.castShadow = false;
    group.add(bakerLight);
    villagePointLights.push({ light: bakerLight, base: 1.85, phase: 2.3 });
  }

  function update(elapsed /* , dt */) {
    // Gentle cozy fireplace/candle flicker in cottage windows
    for (let i = 0; i < flickerList.length; i++) {
      const f = flickerList[i];
      const wave =
        Math.sin(elapsed * f.speed + f.phase) * 0.65 +
        Math.sin(elapsed * (f.speed * 2.13) + f.phase * 1.7) * 0.35;
      f.mat.emissiveIntensity = f.base + wave * f.amp;
    }

    // Softly breathing porch & belfry lanterns
    for (let i = 0; i < glowList.length; i++) {
      const g = glowList[i];
      const pulse = Math.sin(elapsed * 2.1 + g.phase) * 0.08 + Math.sin(elapsed * 4.7 + g.phase) * 0.03;
      g.coreMat.emissiveIntensity = 2.0 + pulse * 2.2;
      g.sprite.material.opacity = g.baseOpacity + pulse * 0.38;
    }

    // Warm twinkling draped fairy-light bulbs
    if (bulbMesh && bulbMesh.instanceColor) {
      for (let i = 0; i < bulbData.length; i++) {
        const d = bulbData[i];
        const twinkle = 1.28 + 0.62 * (0.5 + 0.5 * Math.sin(elapsed * d.speed + d.phase));
        tmpColor.copy(d.baseColor).multiplyScalar(twinkle);
        bulbMesh.setColorAt(i, tmpColor);
      }
      bulbMesh.instanceColor.needsUpdate = true;
    }

    // Subtle living shimmer on shared warm snow spillover lights
    for (let i = 0; i < villagePointLights.length; i++) {
      const pl = villagePointLights[i];
      pl.light.intensity = pl.base + Math.sin(elapsed * 1.9 + pl.phase) * 0.14;
    }
  }

  return {
    group,
    chimneys,
    windowLights,
    update,
  };
}
