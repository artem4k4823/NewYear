import * as THREE from 'three';

// Shared layout constants matching src/world/terrain.js & src/world/houses.js
const ISLAND_RADIUS = 13.5;
const POND_CENTER = { x: 1.8, z: 4.6 };
const POND_RX = 4.0;
const POND_RZ = 2.6;
const ICE_LEVEL = 0.08;

const HOUSE_EXCLUSIONS = [
  { x: -4.6, z: -4.4, r: 3.0 }, // Hero Grand Alpine Lodge
  { x: 4.8, z: -3.6, r: 2.6 },  // Cozy Red Nordic Cottage
  { x: -6.8, z: 1.6, r: 2.5 },  // Nordic Blue-Slate Cottage
  { x: 7.4, z: 1.8, r: 2.6 },   // Warm Cream Baker's Cottage
  { x: 0.6, z: -7.8, r: 2.2 },  // Elevated Hillside Cabin
];

const HERO_TREE_POS = { x: -0.8, z: -0.4 };

// Deterministic seeded PRNG (Mulberry32)
function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isInsidePond(x, z, padding = 0) {
  const rx = POND_RX + padding;
  const rz = POND_RZ + padding;
  const dx = (x - POND_CENTER.x) / rx;
  const dz = (z - POND_CENTER.z) / rz;
  return dx * dx + dz * dz < 1.0;
}

function dist2(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

function isInFrontSightline(x, z) {
  return x >= -3.2 && x <= 3.8 && z > 6.5;
}

/**
 * Generates a lush scalloped evergreen bough tier with drooping branch lobes
 * and closed underside so low angles never show hollow shells.
 */
function createScallopedTierGeometry(
  radiusBottom,
  radiusTop,
  height,
  lobes,
  droop,
  seed,
  radialSegs = 28,
  heightSegs = 5,
  phase = 0,
  lobeStrength = 0.24
) {
  const positions = [];
  const uvs = [];
  const indices = [];

  const ringStride = radialSegs + 1;

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs; // 0 = top, 1 = bottom rim
    const flare = Math.pow(v, 1.12);
    const baseR = radiusTop + (radiusBottom - radiusTop) * flare;
    const baseY = height * (1 - v);

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const angle = u * Math.PI * 2;
      const primaryLobe = 0.5 + 0.5 * Math.cos(angle * lobes + phase);
      const secondaryWave =
        0.5 + 0.5 * Math.sin(angle * (lobes * 2 - 1) + seed * 3.7 + v * 1.4);
      const ruffle = (primaryLobe * 0.72 + secondaryWave * 0.28) - 0.35;
      const edgeWeight = Math.pow(v, 0.72);
      const r = Math.max(0.015, baseR * (1 + lobeStrength * ruffle * edgeWeight));
      const y = baseY - droop * Math.pow(v, 1.75) * (0.45 + 0.55 * primaryLobe);

      positions.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
      uvs.push(u * 2, v);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * ringStride + ix;
      const b = a + 1;
      const c = a + ringStride;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  // Close underside gently upward toward trunk center
  const centerIdx = positions.length / 3;
  positions.push(0, height * 0.16, 0);
  uvs.push(0.5, 0.5);
  const lastRingStart = heightSegs * ringStride;
  for (let ix = 0; ix < radialSegs; ix++) {
    indices.push(lastRingStart + ix + 1, lastRingStart + ix, centerIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a fluffy sculpted snow blanket resting on top of a scalloped evergreen tier.
 */
function createSnowCapTierGeometry(
  radiusBottom,
  radiusTop,
  height,
  lobes,
  droop,
  seed,
  radialSegs = 28,
  heightSegs = 4,
  phase = 0,
  lobeStrength = 0.24,
  thickness = 0.044,
  coverage = 0.42
) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const ringStride = radialSegs + 1;

  // Compute organic scalloped lower snowline per angle:
  // drapes further along outer branch ridges and pulls higher in branch valleys
  // so 60%+ deep evergreen foliage clearly shows on every tier!
  const getMaxV = (angle) => {
    const primaryLobe = 0.5 + 0.5 * Math.cos(angle * lobes + phase);
    const secondaryWave = 0.5 + 0.5 * Math.sin(angle * (lobes * 2 - 1) + seed * 3.7);
    const wave = primaryLobe * 0.72 + secondaryWave * 0.28;
    return Math.min(0.68, Math.max(0.18, coverage * (0.58 + 0.76 * wave)));
  };

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const angle = u * Math.PI * 2;
      const maxV = getMaxV(angle);
      const v = t * maxV;
      const flare = Math.pow(v, 1.12);
      const baseR = radiusTop + (radiusBottom - radiusTop) * flare;
      const baseY = height * (1 - v);

      const primaryLobe = 0.5 + 0.5 * Math.cos(angle * lobes + phase);
      const secondaryWave =
        0.5 + 0.5 * Math.sin(angle * (lobes * 2 - 1) + seed * 3.7 + v * 1.4);
      const ruffle = (primaryLobe * 0.72 + secondaryWave * 0.28) - 0.35;
      const edgeWeight = Math.pow(v, 0.72);
      // Slight soft pillow bulge along the draped snow shoulder
      const puffyOut = 1.012 + 0.03 * Math.sin(t * Math.PI);
      const r = Math.max(
        0.02,
        baseR * (1 + lobeStrength * ruffle * edgeWeight) * puffyOut
      );
      const lobeLift = 0.022 + thickness * (0.45 + 0.55 * primaryLobe) * (1 - 0.25 * t);
      const y = baseY - droop * Math.pow(v, 1.75) * (0.45 + 0.55 * primaryLobe) + lobeLift;

      positions.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
      uvs.push(u * 2.5, t * 1.2);
    }
  }

  // Thin tucked lip rolling slightly inward beneath the snow edge
  const lipStartY = positions.length / 3;
  for (let ix = 0; ix <= radialSegs; ix++) {
    const u = ix / radialSegs;
    const angle = u * Math.PI * 2;
    const vEdge = Math.min(0.72, getMaxV(angle) + 0.02);
    const baseREdge = radiusTop + (radiusBottom - radiusTop) * Math.pow(vEdge, 1.12);
    const baseYEdge = height * (1 - vEdge);
    const primaryLobe = 0.5 + 0.5 * Math.cos(angle * lobes + phase);
    const secondaryWave =
      0.5 + 0.5 * Math.sin(angle * (lobes * 2 - 1) + seed * 3.7 + vEdge * 1.4);
    const ruffle = (primaryLobe * 0.72 + secondaryWave * 0.28) - 0.35;
    const r = Math.max(
      0.02,
      baseREdge * (1 + lobeStrength * ruffle * Math.pow(vEdge, 0.72)) * 0.96
    );
    const y = baseYEdge - droop * Math.pow(vEdge, 1.75) * (0.45 + 0.55 * primaryLobe) - 0.008;
    positions.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
    uvs.push(u * 2.5, 1.0);
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * ringStride + ix;
      const b = a + 1;
      const c = a + ringStride;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const lastMainRow = heightSegs * ringStride;
  for (let ix = 0; ix < radialSegs; ix++) {
    const a = lastMainRow + ix;
    const b = a + 1;
    const c = lipStartY + ix;
    const d = c + 1;
    indices.push(a, b, d);
    indices.push(a, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an extruded faceted 8-pointed Christmas star topper geometry.
 */
function createStarTopperGeometry(outerR = 0.34, innerR = 0.145, depth = 0.075, points = 8) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const isOuter = i % 2 === 0;
    const isCardinal = i % 4 === 0;
    const r = isOuter ? (isCardinal ? outerR : outerR * 0.72) : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Creates a miniature wrapped gift box with crossed satin ribbons and double-loop bow.
 */
function createGiftBox({ w, h, d, wrapMat, ribbonMat, round = false }) {
  const gift = new THREE.Group();

  if (round) {
    const r = Math.min(w, d) * 0.52;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, 20),
      wrapMat
    );
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    gift.add(body);

    const lidH = Math.min(0.09, h * 0.28);
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.05, r * 1.05, lidH, 20),
      wrapMat
    );
    lid.position.y = h - lidH * 0.35;
    lid.castShadow = true;
    gift.add(lid);

    // Crossed ribbon strips over lid & down sides
    const ribA = new THREE.Mesh(
      new THREE.BoxGeometry(r * 2.12, h + 0.025, Math.max(0.04, r * 0.24)),
      ribbonMat
    );
    ribA.position.y = h * 0.5 + 0.008;
    gift.add(ribA);

    const ribB = ribA.clone();
    ribB.rotation.y = Math.PI * 0.5;
    gift.add(ribB);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wrapMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    gift.add(body);

    const lidH = Math.min(0.085, h * 0.28);
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.032, lidH, d + 0.032),
      wrapMat
    );
    lid.position.y = h - lidH * 0.38;
    lid.castShadow = true;
    gift.add(lid);

    const bandW = Math.max(0.04, Math.min(w, d) * 0.17);
    const ribX = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.048, h + 0.03, bandW),
      ribbonMat
    );
    ribX.position.y = h * 0.5 + 0.01;
    gift.add(ribX);

    const ribZ = new THREE.Mesh(
      new THREE.BoxGeometry(bandW, h + 0.03, d + 0.048),
      ribbonMat
    );
    ribZ.position.y = h * 0.5 + 0.01;
    gift.add(ribZ);
  }

  // Cute double-loop satin bow on top
  const bowY = h + 0.025;
  const bowScale = Math.min(w, d) * 0.36;
  const loopGeo = new THREE.TorusGeometry(bowScale * 0.55, bowScale * 0.16, 8, 16);
  const bowGroup = new THREE.Group();
  bowGroup.position.y = bowY;

  for (let i = 0; i < 4; i++) {
    const loop = new THREE.Mesh(loopGeo, ribbonMat);
    const angle = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    loop.position.set(
      Math.cos(angle) * bowScale * 0.5,
      bowScale * 0.22,
      Math.sin(angle) * bowScale * 0.5
    );
    loop.rotation.y = -angle;
    loop.rotation.z = 0.55;
    loop.scale.set(1.25, 0.72, 0.75);
    bowGroup.add(loop);
  }
  const knot = new THREE.Mesh(
    new THREE.SphereGeometry(bowScale * 0.24, 10, 8),
    ribbonMat
  );
  knot.position.y = bowScale * 0.16;
  bowGroup.add(knot);
  gift.add(bowGroup);

  return gift;
}

/**
 * Creates an interactive wrapped gift box split into baseGroup (body + vertical ribbons + warm inner glow)
 * and lidPivot (rear-hinged lid + bow) with a generous invisible raycast hitbox and base halo.
 */
function createInteractiveGiftBox({
  index,
  w,
  h,
  d,
  wrapMat,
  ribbonMat,
  round = false,
  glowSpriteTex = null,
}) {
  const root = new THREE.Group();
  root.name = `interactive_gift_${index}`;

  const bodyWrapGroup = new THREE.Group();
  root.add(bodyWrapGroup);

  const baseGroup = new THREE.Group();
  bodyWrapGroup.add(baseGroup);

  const lidH = Math.min(0.095, h * 0.28);
  const bodyH = h - lidH * 0.35;
  const r = Math.min(w, d) * 0.52;

  // Warm golden inner glow core revealed as the lid pops open
  const innerCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffe29c,
    emissive: 0xffc652,
    emissiveIntensity: 0.0,
    roughness: 0.35,
  });
  const innerDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f1a,
    roughness: 0.9,
  });

  if (round) {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, bodyH, 20),
      wrapMat
    );
    body.position.y = bodyH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    baseGroup.add(body);

    const innerCavity = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.84, r * 0.84, 0.03, 18),
      innerDarkMat
    );
    innerCavity.position.y = bodyH - 0.008;
    baseGroup.add(innerCavity);

    const innerCore = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.56, 12, 10),
      innerCoreMat
    );
    innerCore.scale.set(1, 0.55, 1);
    innerCore.position.y = bodyH - 0.04;
    baseGroup.add(innerCore);

    // Side vertical ribbon bands (split around body height, not covering top opening)
    const ribA = new THREE.Mesh(
      new THREE.BoxGeometry(r * 2.09, bodyH + 0.006, Math.max(0.042, r * 0.24)),
      ribbonMat
    );
    ribA.position.y = bodyH * 0.5;
    baseGroup.add(ribA);

    const ribB = ribA.clone();
    ribB.rotation.y = Math.PI * 0.5;
    baseGroup.add(ribB);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), wrapMat);
    body.position.y = bodyH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    baseGroup.add(body);

    const innerCavity = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.86, 0.03, d * 0.86),
      innerDarkMat
    );
    innerCavity.position.y = bodyH - 0.008;
    baseGroup.add(innerCavity);

    const innerCore = new THREE.Mesh(
      new THREE.SphereGeometry(Math.min(w, d) * 0.34, 12, 10),
      innerCoreMat
    );
    innerCore.scale.set(1.05, 0.55, 1.05);
    innerCore.position.y = bodyH - 0.03;
    baseGroup.add(innerCore);

    const bandW = Math.max(0.042, Math.min(w, d) * 0.17);
    const ribX = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.032, bodyH + 0.006, bandW),
      ribbonMat
    );
    ribX.position.y = bodyH * 0.5;
    baseGroup.add(ribX);

    const ribZ = new THREE.Mesh(
      new THREE.BoxGeometry(bandW, bodyH + 0.006, d + 0.032),
      ribbonMat
    );
    ribZ.position.y = bodyH * 0.5;
    baseGroup.add(ribZ);
  }

  // Rear-hinged lidPivot so rotating .rotation.x negative swings lid up & backward
  const hingeZ = round ? -r * 0.96 : -d * 0.5;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, bodyH, hingeZ);
  bodyWrapGroup.add(lidPivot);

  const lidOffsetZ = -hingeZ;
  if (round) {
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.06, r * 1.06, lidH, 20),
      wrapMat
    );
    lid.position.set(0, lidH * 0.32, lidOffsetZ);
    lid.castShadow = true;
    lidPivot.add(lid);

    const lidRibA = new THREE.Mesh(
      new THREE.BoxGeometry(r * 2.16, lidH + 0.02, Math.max(0.042, r * 0.24)),
      ribbonMat
    );
    lidRibA.position.set(0, lidH * 0.36, lidOffsetZ);
    lidPivot.add(lidRibA);

    const lidRibB = lidRibA.clone();
    lidRibB.rotation.y = Math.PI * 0.5;
    lidPivot.add(lidRibB);
  } else {
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.04, lidH, d + 0.04),
      wrapMat
    );
    lid.position.set(0, lidH * 0.32, lidOffsetZ);
    lid.castShadow = true;
    lidPivot.add(lid);

    const bandW = Math.max(0.042, Math.min(w, d) * 0.17);
    const lidRibX = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.056, lidH + 0.02, bandW),
      ribbonMat
    );
    lidRibX.position.set(0, lidH * 0.36, lidOffsetZ);
    lidPivot.add(lidRibX);

    const lidRibZ = new THREE.Mesh(
      new THREE.BoxGeometry(bandW, lidH + 0.02, d + 0.056),
      ribbonMat
    );
    lidRibZ.position.set(0, lidH * 0.36, lidOffsetZ);
    lidPivot.add(lidRibZ);
  }

  // Cute double-loop satin bow attached cleanly to the lid
  const bowScale = Math.min(w, d) * 0.38;
  const loopGeo = new THREE.TorusGeometry(bowScale * 0.56, bowScale * 0.17, 8, 16);
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, lidH * 0.85, lidOffsetZ);

  for (let i = 0; i < 4; i++) {
    const loop = new THREE.Mesh(loopGeo, ribbonMat);
    const angle = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    loop.position.set(
      Math.cos(angle) * bowScale * 0.5,
      bowScale * 0.22,
      Math.sin(angle) * bowScale * 0.5
    );
    loop.rotation.y = -angle;
    loop.rotation.z = 0.55;
    loop.scale.set(1.25, 0.72, 0.75);
    bowGroup.add(loop);
  }
  const knot = new THREE.Mesh(
    new THREE.SphereGeometry(bowScale * 0.25, 10, 8),
    ribbonMat
  );
  knot.position.y = bowScale * 0.16;
  bowGroup.add(knot);
  lidPivot.add(bowGroup);

  // Inner golden light sprite rising softly when opened
  const innerHaloMat = new THREE.SpriteMaterial({
    map: glowSpriteTex,
    color: 0xffd578,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerHalo = new THREE.Sprite(innerHaloMat);
  innerHalo.position.set(0, bodyH + 0.24, 0);
  innerHalo.scale.set(0.95, 0.95, 1);
  bodyWrapGroup.add(innerHalo);

  // Subtle breathing golden base cue disc on the snow so gifts feel alive & clickable
  const baseGlowMat = new THREE.MeshBasicMaterial({
    map: glowSpriteTex,
    color: 0xffcf70,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const baseGlowSize = Math.max(w, d) * 1.95;
  const baseGlow = new THREE.Mesh(
    new THREE.CircleGeometry(baseGlowSize * 0.5, 20),
    baseGlowMat
  );
  baseGlow.rotation.x = -Math.PI * 0.5;
  baseGlow.position.y = 0.025;
  root.add(baseGlow);

  // Generous invisible tap/click hitbox for effortless mobile & desktop raycasting
  const hitboxW = Math.max(w * 1.48, 0.74);
  const hitboxH = Math.max(h * 1.65, 0.72);
  const hitboxD = Math.max(d * 1.48, 0.74);
  const hitboxMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(hitboxW, hitboxH, hitboxD),
    hitboxMat
  );
  hitbox.position.set(0, hitboxH * 0.48, 0);
  hitbox.userData = { giftIndex: index };
  root.add(hitbox);

  return {
    root,
    bodyWrapGroup,
    lidPivot,
    lidBaseY: bodyH,
    innerCoreMat,
    innerHalo,
    innerHaloMat,
    baseGlowMat,
    baseGlow,
    hitbox,
    height: h,
    isOpen: false,
    visited: false,
    openProgress: 0,
    hoverProgress: 0,
    phase: index * 0.85,
  };
}

/**
 * Main factory building all handcrafted village trees, hero Christmas tree,
 * bridge, snowman, lampposts, sleigh, benches, fences, firewood, lanterns, and 2027 signpost.
 */
export function createProps(textures = {}, getTerrainHeight, options = {}) {
  const isMobile = Boolean(options.isMobile);
  const rng = createRng(20270101);
  const group = new THREE.Group();
  group.name = 'village_props';

  const safeGround = (x, z) => {
    if (typeof getTerrainHeight === 'function') {
      const y = getTerrainHeight(x, z);
      if (Number.isFinite(y)) return y;
    }
    return 0.25;
  };

  // Shared materials (carefully tuned for crisp matte snow + selective emissive bloom)
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5ff,
    map: textures.snowMap || null,
    bumpMap: textures.snowBump || null,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.02,
  });

  const snowSoftMat = new THREE.MeshStandardMaterial({
    color: 0xebf2ff,
    bumpMap: textures.snowBump || null,
    bumpScale: 0.032,
    roughness: 0.9,
    metalness: 0.02,
  });

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e2a,
    map: textures.woodLogMap || null,
    roughness: 0.92,
    metalness: 0.02,
  });

  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x4b3222,
    map: textures.woodDarkMap || null,
    roughness: 0.78,
    metalness: 0.06,
  });

  const woodWarmMat = new THREE.MeshStandardMaterial({
    color: 0x7a5233,
    map: textures.woodLogMap || null,
    roughness: 0.85,
    metalness: 0.04,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x202632,
    roughness: 0.42,
    metalness: 0.78,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9b15e,
    roughness: 0.26,
    metalness: 0.88,
  });

  const crimsonLacquerMat = new THREE.MeshStandardMaterial({
    color: 0x9d1f2e,
    roughness: 0.34,
    metalness: 0.14,
  });

  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0xb92235,
    roughness: 0.92,
    metalness: 0.0,
  });

  const scarfCreamMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead8,
    roughness: 0.9,
    metalness: 0.0,
  });

  const goldRibbonMat = new THREE.MeshStandardMaterial({
    color: 0xf2c86b,
    roughness: 0.24,
    metalness: 0.76,
    emissive: 0x4a3108,
    emissiveIntensity: 0.18,
  });

  const redRibbonMat = new THREE.MeshStandardMaterial({
    color: 0xc82337,
    roughness: 0.28,
    metalness: 0.35,
  });

  const silverRibbonMat = new THREE.MeshStandardMaterial({
    color: 0xe3ecf7,
    roughness: 0.2,
    metalness: 0.82,
  });

  const greenRibbonMat = new THREE.MeshStandardMaterial({
    color: 0x226845,
    roughness: 0.32,
    metalness: 0.32,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x677282,
    roughness: 0.92,
    metalness: 0.04,
  });

  // Gift wrap materials from procedural textures (slightly richer festive sheen for visibility)
  const fallbackWrapColors = [0xc2253a, 0x206e4d, 0x2754a3, 0xf6e6cc];
  const subtleWrapEmissive = [0x2a0810, 0x062015, 0x081632, 0x261d10];
  const wrapMats = [];
  for (let i = 0; i < 4; i++) {
    const tex = Array.isArray(textures.giftWrapMaps) ? textures.giftWrapMaps[i] : null;
    wrapMats.push(
      new THREE.MeshStandardMaterial({
        color: tex ? 0xffffff : fallbackWrapColors[i],
        map: tex || null,
        emissive: subtleWrapEmissive[i],
        emissiveIntensity: 0.22,
        roughness: 0.42,
        metalness: 0.16,
      })
    );
  }

  // Animated registry lists
  const animatedLights = [];     // { mesh, mat, baseIntensity, speed, phase, amp }
  const animatedSprites = [];    // { sprite, baseOpacity, baseScale, speed, phase, amp }
  const starHaloSprites = [];
  const twinklingBulbGroups = []; // { mesh, colors, baseColors, phases, speeds }
  const lampAnchors = [];
  let scarfTailGroup = null;
  let starTopperGroup = null;

  const makeGlowSprite = (colorHex, scale, opacity) => {
    const mat = new THREE.SpriteMaterial({
      map: textures.softGlowSprite || null,
      color: colorHex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scale, scale, 1);
    return sprite;
  };

  // =========================================================================
  // 1. HERO CENTRAL CHRISTMAS TREE at (-0.8, -0.4)
  // =========================================================================
  const heroGroup = new THREE.Group();
  heroGroup.name = 'hero_christmas_tree';
  const htx = HERO_TREE_POS.x;
  const htz = HERO_TREE_POS.z;
  const htGroundY = safeGround(htx, htz);
  heroGroup.position.set(htx, htGroundY, htz);
  group.add(heroGroup);

  // Soft snow mound collar + festive crimson felt skirt tucked beneath the gifts
  const skirtSnow = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.95, 0.34, 28),
    snowSoftMat
  );
  skirtSnow.position.y = -0.05;
  skirtSnow.receiveShadow = true;
  heroGroup.add(skirtSnow);

  const treeSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.18, 0.045, 24),
    new THREE.MeshStandardMaterial({
      color: 0x8f1e2e,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  treeSkirt.position.y = 0.11;
  treeSkirt.receiveShadow = true;
  heroGroup.add(treeSkirt);

  const skirtTrim = new THREE.Mesh(
    new THREE.TorusGeometry(1.17, 0.025, 8, 32),
    goldRibbonMat
  );
  skirtTrim.rotation.x = Math.PI * 0.5;
  skirtTrim.position.y = 0.12;
  heroGroup.add(skirtTrim);

  // Sturdy trunk sunk deep into terrain
  const heroTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.25, 1.4, 12),
    barkMat
  );
  heroTrunk.position.y = 0.2;
  heroTrunk.castShadow = true;
  heroTrunk.receiveShadow = true;
  heroGroup.add(heroTrunk);

  const heroSpruceMat = new THREE.MeshStandardMaterial({
    color: 0x164a35,
    roughness: 0.84,
    metalness: 0.04,
  });

  // 6 lush sculpted scalloped evergreen tiers + matching fluffy snow caps
  const heroTiers = [
    { y: 0.62, rBot: 1.62, rTop: 0.86, h: 1.02, lobes: 11, droop: 0.18, phase: 0.2 },
    { y: 1.32, rBot: 1.38, rTop: 0.72, h: 0.96, lobes: 10, droop: 0.16, phase: 0.8 },
    { y: 1.98, rBot: 1.14, rTop: 0.58, h: 0.88, lobes: 9, droop: 0.14, phase: 1.5 },
    { y: 2.58, rBot: 0.90, rTop: 0.43, h: 0.80, lobes: 8, droop: 0.12, phase: 2.2 },
    { y: 3.12, rBot: 0.66, rTop: 0.27, h: 0.70, lobes: 7, droop: 0.09, phase: 2.9 },
    { y: 3.60, rBot: 0.42, rTop: 0.04, h: 0.68, lobes: 6, droop: 0.07, phase: 3.6 },
  ];

  heroTiers.forEach((tier, idx) => {
    const foliageGeo = createScallopedTierGeometry(
      tier.rBot,
      tier.rTop,
      tier.h,
      tier.lobes,
      tier.droop,
      1.3 + idx * 1.9,
      32,
      5,
      tier.phase,
      0.28
    );
    const foliage = new THREE.Mesh(foliageGeo, heroSpruceMat);
    foliage.position.y = tier.y;
    foliage.castShadow = true;
    foliage.receiveShadow = true;
    heroGroup.add(foliage);

    // Lighter frosting on hero tree so rich emerald green, garland & ornaments shine!
    const capGeo = createSnowCapTierGeometry(
      tier.rBot * 0.985,
      tier.rTop * 0.975,
      tier.h,
      tier.lobes,
      tier.droop,
      1.3 + idx * 1.9,
      32,
      4,
      tier.phase,
      0.28,
      0.044 - idx * 0.003,
      0.32 + idx * 0.015
    );
    const cap = new THREE.Mesh(capGeo, snowMat);
    cap.position.y = tier.y;
    cap.receiveShadow = true;
    heroGroup.add(cap);
  });

  // Helper computing outer conical surface radius at normalized height t ∈ [0, 1]
  const heroSurfaceRadius = (t) => {
    // Follows tiered spruce envelope nicely outside foliage tips
    const base = 1.66 * (1 - t * 0.92);
    const tierRipple = 0.09 * Math.sin(t * Math.PI * 10);
    return Math.max(0.14, base + tierRipple);
  };

  // Spiraling golden tinsel/wire garland wrapping smoothly base -> top
  const garlandPoints = [];
  const turns = 5.4;
  const gSteps = 120;
  for (let i = 0; i <= gSteps; i++) {
    const t = i / gSteps;
    const angle = t * Math.PI * 2 * turns;
    const y = 0.68 + t * 3.28;
    const r = heroSurfaceRadius(t) + 0.055;
    garlandPoints.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }
  const garlandCurve = new THREE.CatmullRomCurve3(garlandPoints);
  const garlandTube = new THREE.Mesh(
    new THREE.TubeGeometry(garlandCurve, 130, 0.017, 6, false),
    new THREE.MeshStandardMaterial({
      color: 0xfad27c,
      emissive: 0xffb84a,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.8,
    })
  );
  heroGroup.add(garlandTube);

  // Secondary delicate golden bead strand counter-draping gently
  const bulbCount = 124;
  const bulbGeo = new THREE.SphereGeometry(0.036, 8, 6);
  const bulbMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });
  const heroBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
  const bulbPalette = [
    new THREE.Color(0xffe094).multiplyScalar(1.9), // warm champagne gold
    new THREE.Color(0xffc05e).multiplyScalar(1.85), // cozy amber
    new THREE.Color(0xfff4d6).multiplyScalar(1.75), // warm ivory
    new THREE.Color(0xff6b6b).multiplyScalar(1.65), // ruby festive accent
  ];
  const heroBulbBaseColors = [];
  const heroBulbPhases = [];
  const heroBulbSpeeds = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < bulbCount; i++) {
    const t = i / (bulbCount - 1);
    const onMainSpiral = i % 5 !== 0;
    let pos;
    if (onMainSpiral) {
      pos = garlandCurve.getPoint(t);
      const out = pos.clone().setY(0).normalize().multiplyScalar(0.032);
      pos.add(out);
      pos.y -= 0.02 + Math.sin(i * 1.9) * 0.018;
    } else {
      const angle = t * Math.PI * 2 * turns + Math.PI * 0.9;
      const r = heroSurfaceRadius(t) + 0.03;
      const y = 0.72 + t * 3.16;
      pos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }
    dummy.position.copy(pos);
    dummy.rotation.set(0, 0, 0);
    const s = 0.8 + rng() * 0.55;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    heroBulbs.setMatrixAt(i, dummy.matrix);

    const pick = rng();
    const baseC =
      pick < 0.45
        ? bulbPalette[0].clone()
        : pick < 0.76
          ? bulbPalette[1].clone()
          : pick < 0.90
            ? bulbPalette[2].clone()
            : bulbPalette[3].clone();
    heroBulbBaseColors.push(baseC);
    heroBulbs.setColorAt(i, baseC);
    heroBulbPhases.push(rng() * Math.PI * 2);
    heroBulbSpeeds.push(1.8 + rng() * 2.8);
  }
  heroBulbs.instanceMatrix.needsUpdate = true;
  if (heroBulbs.instanceColor) heroBulbs.instanceColor.needsUpdate = true;
  heroGroup.add(heroBulbs);
  twinklingBulbGroups.push({
    mesh: heroBulbs,
    baseColors: heroBulbBaseColors,
    phases: heroBulbPhases,
    speeds: heroBulbSpeeds,
  });

  // Glossy glass ornaments (red, gold, silver-ice, royal-blue) + gold caps
  const baubleGeo = new THREE.SphereGeometry(0.088, 14, 12);
  const baubleCapGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.038, 8);
  const baubleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.82,
    emissive: 0x1a1008,
    emissiveIntensity: 0.18,
  });
  const baublePositions = [];
  for (let ti = 0; ti < heroTiers.length - 1; ti++) {
    const tier = heroTiers[ti];
    const count = 16 - ti * 2;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + tier.phase * 0.65 + (rng() - 0.5) * 0.22;
      const vPos = 0.66 + (rng() - 0.5) * 0.22;
      const rBase = tier.rTop + (tier.rBot - tier.rTop) * Math.pow(vPos, 1.12);
      const lobe = 0.5 + 0.5 * Math.cos(a * tier.lobes + tier.phase);
      const r = rBase * (1 + 0.18 * (lobe - 0.3)) + 0.035;
      const y = tier.y + tier.h * (1 - vPos) - tier.droop * Math.pow(vPos, 1.75) * lobe - 0.015;
      baublePositions.push({
        pos: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
        scale: (0.85 + rng() * 0.34) * (1 - ti * 0.055),
        colorIdx: (k + ti) % 4,
      });
    }
  }
  const baubleMesh = new THREE.InstancedMesh(baubleGeo, baubleMat, baublePositions.length);
  const capMesh = new THREE.InstancedMesh(baubleCapGeo, brassMat, baublePositions.length);
  const baubleColors = [
    new THREE.Color(0xc91e34), // deep ruby red
    new THREE.Color(0xf4c968), // champagne gold
    new THREE.Color(0xdcebf9), // silver-ice
    new THREE.Color(0x285cc4), // royal blue
  ];

  baublePositions.forEach((b, i) => {
    dummy.position.copy(b.pos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(b.scale);
    dummy.updateMatrix();
    baubleMesh.setMatrixAt(i, dummy.matrix);
    baubleMesh.setColorAt(i, baubleColors[b.colorIdx]);

    dummy.position.set(b.pos.x, b.pos.y + 0.088 * b.scale, b.pos.z);
    dummy.scale.setScalar(b.scale);
    dummy.updateMatrix();
    capMesh.setMatrixAt(i, dummy.matrix);
  });
  baubleMesh.instanceMatrix.needsUpdate = true;
  if (baubleMesh.instanceColor) baubleMesh.instanceColor.needsUpdate = true;
  capMesh.instanceMatrix.needsUpdate = true;
  heroGroup.add(baubleMesh, capMesh);

  // Subtle ambient warm golden micro-glow sprites around tree tiers for dreamy aura
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const t = 0.25 + (i % 3) * 0.24;
    const r = heroSurfaceRadius(t) + 0.1;
    const y = 0.95 + t * 2.55;
    const sp = makeGlowSprite(i % 2 === 0 ? 0xffd178 : 0xffebb8, 1.15, 0.24);
    sp.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    heroGroup.add(sp);
    animatedSprites.push({
      sprite: sp,
      baseOpacity: 0.24,
      baseScale: 1.15,
      speed: 1.3 + i * 0.25,
      phase: i * 1.1,
      amp: 0.08,
    });
  }

  // Radiant golden 8-pointed star topper + glowing layered halo
  const starLocalY = 4.46;
  starTopperGroup = new THREE.Group();
  starTopperGroup.position.set(0, starLocalY, 0);
  heroGroup.add(starTopperGroup);

  const finialCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.28, 10),
    brassMat
  );
  finialCone.position.y = -0.22;
  starTopperGroup.add(finialCone);

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffe49a,
    emissive: 0xffc652,
    emissiveIntensity: 2.25,
    roughness: 0.18,
    metalness: 0.85,
  });
  const starMain = new THREE.Mesh(
    createStarTopperGeometry(0.36, 0.145, 0.068, 8),
    starMat
  );
  starTopperGroup.add(starMain);

  // Subtle cross-plane diamond gleam so side views are equally radiant
  const starCross = new THREE.Mesh(
    createStarTopperGeometry(0.28, 0.11, 0.048, 8),
    starMat
  );
  starCross.rotation.y = Math.PI * 0.5;
  starTopperGroup.add(starCross);

  const starHaloBig = makeGlowSprite(0xffd272, 2.2, 0.55);
  starTopperGroup.add(starHaloBig);
  const starHaloCore = makeGlowSprite(0xfff5d4, 1.05, 0.65);
  starTopperGroup.add(starHaloCore);
  starHaloSprites.push(starHaloBig, starHaloCore);

  // Budget-friendly subtle warm light right near the tree crown (only 1 light on desktop!)
  if (!isMobile) {
    const treeGlowLight = new THREE.PointLight(0xffcb78, 2.4, 8.5, 1.7);
    treeGlowLight.position.set(0, 2.8, 1.15);
    heroGroup.add(treeGlowLight);
    animatedLights.push({
      light: treeGlowLight,
      baseIntensity: 2.4,
      speed: 1.5,
      phase: 0.3,
      amp: 0.25,
    });
  }

  const heroTreeTop = new THREE.Vector3(htx, htGroundY + starLocalY, htz);

  // 3 hero interactive wrapped gift boxes arranged clearly along the front camera-facing arc
  // (index 0: crimson+gold, index 1: emerald+gold, index 2: royal-blue+silver hatbox)
  const giftSpecs = [
    { angle: 2.08, dist: 1.64, w: 0.64, h: 0.46, d: 0.56, wrap: 0, rib: goldRibbonMat, rot: 0.30 },
    { angle: 1.52, dist: 1.72, w: 0.56, h: 0.60, d: 0.52, wrap: 1, rib: goldRibbonMat, rot: -0.14 },
    { angle: 0.88, dist: 1.66, w: 0.62, h: 0.44, d: 0.62, wrap: 2, rib: silverRibbonMat, rot: -0.26, round: true },
  ];

  const giftItems = [];
  const giftHitboxes = [];
  let hoveredGiftIndex = -1;

  giftSpecs.forEach((g, idx) => {
    const gx = htx + Math.cos(g.angle) * g.dist;
    const gz = htz + Math.sin(g.angle) * g.dist;
    const gy = safeGround(gx, gz);
    const item = createInteractiveGiftBox({
      index: idx,
      w: g.w,
      h: g.h,
      d: g.d,
      wrapMat: wrapMats[g.wrap % wrapMats.length],
      ribbonMat: g.rib,
      round: Boolean(g.round),
      glowSpriteTex: textures.softGlowSprite || null,
    });
    item.root.position.set(gx, gy + 0.02, gz);
    item.root.rotation.y = g.rot;
    item.baseY = gy + 0.02;
    group.add(item.root);
    giftItems.push(item);
    giftHitboxes.push(item.hitbox);
  });

  function getGiftWorldPos(index) {
    const item = giftItems[index];
    const out = new THREE.Vector3();
    if (!item) return out;
    item.root.updateMatrixWorld(true);
    item.root.getWorldPosition(out);
    out.y += item.height * 0.65;
    return out;
  }

  function openGift(index) {
    const item = giftItems[index];
    if (!item) return new THREE.Vector3();
    item.isOpen = true;
    item.visited = true;
    return getGiftWorldPos(index);
  }

  function closeGift(index) {
    if (index === undefined || index === null) {
      for (let i = 0; i < giftItems.length; i++) {
        giftItems[i].isOpen = false;
      }
      return;
    }
    const item = giftItems[index];
    if (item) item.isOpen = false;
  }

  function setHoveredGift(index) {
    hoveredGiftIndex =
      typeof index === 'number' && index >= 0 && index < giftItems.length
        ? index
        : -1;
  }

  function isGiftOpened(index) {
    const item = giftItems[index];
    return Boolean(item && item.visited);
  }

  function getAllGiftWorldPositions() {
    return giftItems.map((_, index) => ({
      index,
      position: getGiftWorldPos(index),
    }));
  }

  // =========================================================================
  // 2. SURROUNDING SNOW-LADEN PINE FOREST (~24–26 trees)
  // =========================================================================
  // Curated harmonious layout framing the back ridge, flanks, and outer corners
  // while keeping houses, pond, props, and front sightline crystal clear!
  const candidateTrees = [
    // Lush elevated back alpine ridge framing hillside cabin (0.6, -7.8)
    { x: -1.8, z: -9.8, h: 3.9, lit: false },
    { x: -3.6, z: -9.4, h: 3.4, lit: false },
    { x: -5.8, z: -8.6, h: 3.7, lit: false },
    { x: -7.9, z: -7.2, h: 3.1, lit: false },
    { x: -2.4, z: -7.6, h: 2.7, lit: true },
    { x: 2.9, z: -9.6, h: 3.8, lit: false },
    { x: 4.8, z: -8.9, h: 3.2, lit: false },
    { x: 6.9, z: -7.6, h: 3.5, lit: false },
    { x: 8.6, z: -5.8, h: 2.9, lit: false },
    { x: 4.1, z: -6.8, h: 2.5, lit: true },
    { x: -0.4, z: -11.0, h: 4.1, lit: false },
    // Left flank behind/around grand lodge & blue cottage
    { x: -9.2, z: -4.8, h: 3.3, lit: false },
    { x: -10.2, z: -2.2, h: 3.0, lit: false },
    { x: -10.5, z: 0.3, h: 2.6, lit: false },
    { x: -10.1, z: 3.0, h: 2.8, lit: false },
    { x: -8.5, z: 5.2, h: 2.4, lit: false },
    { x: -6.9, z: 6.9, h: 2.1, lit: true },
    // Right flank behind/around red & baker's cottages
    { x: 9.8, z: -3.1, h: 3.2, lit: false },
    { x: 10.6, z: -0.4, h: 2.7, lit: false },
    { x: 10.9, z: 2.9, h: 2.9, lit: false },
    { x: 9.2, z: 5.1, h: 2.4, lit: false },
    { x: 7.5, z: 6.8, h: 2.0, lit: true },
    // Cozy inner framing accents safely away from cottages, paths & sightline
    { x: 1.55, z: -4.3, h: 2.25, lit: true },
    { x: 2.25, z: -6.0, h: 2.65, lit: false },
    { x: -8.0, z: -2.1, h: 2.2, lit: false },
    { x: 7.2, z: -1.4, h: 2.3, lit: true },
  ];

  // Filter strictly against island rim, houses, pond, front camera sightline, & hero tree
  const validTrees = candidateTrees.filter((t) => {
    const r = Math.hypot(t.x, t.z);
    if (r > ISLAND_RADIUS - 1.35) return false;
    if (isInFrontSightline(t.x, t.z)) return false;
    if (isInsidePond(t.x, t.z, 1.0)) return false;
    if (dist2(t.x, t.z, htx, htz) < 2.6) return false;
    for (const h of HOUSE_EXCLUSIONS) {
      if (dist2(t.x, t.z, h.x, h.z) < h.r + 0.55) return false;
    }
    return true;
  });

  // Pre-build 2 distinct scalloped pine tier templates for richness + low geometry count
  const pinePalette = [0x153b2c, 0x1b4634, 0x204d39, 0x174031];
  const pineMats = pinePalette.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0.02 })
  );

  const tierGeoCache = [0, 1, 2, 3].map((i) => ({
    green: createScallopedTierGeometry(1.0, 0.22, 1.0, 8 - Math.min(2, Math.floor(i / 2)), 0.22, 4.2 + i * 2.1, 20, 3, i * 0.7, 0.30),
    snow: createSnowCapTierGeometry(0.985, 0.21, 1.0, 8 - Math.min(2, Math.floor(i / 2)), 0.22, 4.2 + i * 2.1, 20, 3, i * 0.7, 0.30, 0.048, 0.43),
  }));

  const pineLightPositions = [];
  const forestGroup = new THREE.Group();
  forestGroup.name = 'pine_forest';
  group.add(forestGroup);

  validTrees.forEach((spec, idx) => {
    const jitterX = (rng() - 0.5) * 0.18;
    const jitterZ = (rng() - 0.5) * 0.18;
    const tx = spec.x + jitterX;
    const tz = spec.z + jitterZ;
    const ty = safeGround(tx, tz);
    const treeH = spec.h;
    const scaleXZ = treeH * 0.34 * (0.9 + rng() * 0.2);

    const tree = new THREE.Group();
    tree.position.set(tx, ty, tz);
    tree.rotation.set(
      (rng() - 0.5) * 0.055,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 0.055
    );

    // Sunk trunk so slopes never expose floating gap
    const trunkH = treeH * 0.38 + 0.75;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(scaleXZ * 0.10, scaleXZ * 0.16, trunkH, 7),
      barkMat
    );
    trunk.position.y = trunkH * 0.5 - 0.75;
    trunk.castShadow = !isMobile;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const pMat = pineMats[idx % pineMats.length];
    const numTiers = treeH > 3.1 ? 4 : 3;
    for (let ti = 0; ti < numTiers; ti++) {
      const f = ti / numTiers;
      const tierY = treeH * (0.14 + f * 0.58);
      const tierR = scaleXZ * (1.0 - f * 0.56);
      const tierH = treeH * (0.38 - f * 0.055);
      const cache = tierGeoCache[ti % tierGeoCache.length];

      const gMesh = new THREE.Mesh(cache.green, pMat);
      gMesh.position.y = tierY;
      gMesh.scale.set(tierR, tierH, tierR);
      gMesh.rotation.y = ti * 1.15;
      gMesh.castShadow = true;
      gMesh.receiveShadow = true;
      tree.add(gMesh);

      const sMesh = new THREE.Mesh(cache.snow, snowMat);
      sMesh.position.y = tierY;
      sMesh.scale.set(tierR, tierH, tierR);
      sMesh.rotation.y = ti * 1.15;
      sMesh.receiveShadow = true;
      tree.add(sMesh);
    }

    // Add tiny twinkling warm bulbs on select inner pine trees near the village square
    if (spec.lit) {
      for (let b = 0; b < 7; b++) {
        const bf = 0.24 + (b / 7) * 0.55;
        const ba = b * 2.1 + rng() * 0.8;
        const br = scaleXZ * (1 - bf * 0.62) * 0.86;
        pineLightPositions.push(
          new THREE.Vector3(
            tx + Math.cos(ba) * br,
            ty + treeH * bf + 0.14,
            tz + Math.sin(ba) * br
          )
        );
      }
    }

    forestGroup.add(tree);
  });

  if (pineLightPositions.length > 0) {
    const pBulbGeo = new THREE.SphereGeometry(0.03, 6, 5);
    const pBulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pineBulbs = new THREE.InstancedMesh(pBulbGeo, pBulbMat, pineLightPositions.length);
    const pBaseColors = [];
    const pPhases = [];
    const pSpeeds = [];
    pineLightPositions.forEach((pos, i) => {
      dummy.position.copy(pos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.85 + rng() * 0.4);
      dummy.updateMatrix();
      pineBulbs.setMatrixAt(i, dummy.matrix);
      const col = new THREE.Color(i % 3 === 0 ? 0xffe4a0 : 0xffbe63).multiplyScalar(1.75);
      pBaseColors.push(col);
      pineBulbs.setColorAt(i, col);
      pPhases.push(rng() * Math.PI * 2);
      pSpeeds.push(1.4 + rng() * 2.2);
    });
    pineBulbs.instanceMatrix.needsUpdate = true;
    if (pineBulbs.instanceColor) pineBulbs.instanceColor.needsUpdate = true;
    group.add(pineBulbs);
    twinklingBulbGroups.push({
      mesh: pineBulbs,
      baseColors: pBaseColors,
      phases: pPhases,
      speeds: pSpeeds,
    });
  }

  // =========================================================================
  // 3. ARCHED WOODEN FOOTBRIDGE at (-1.6, 4.2) across left cove of pond
  // =========================================================================
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'wooden_footbridge';
  const bx = -1.6;
  const bz = 4.2;
  const bridgeBaseY = Math.max(ICE_LEVEL + 0.02, safeGround(bx, bz));
  bridgeGroup.position.set(bx, bridgeBaseY, bz);
  bridgeGroup.rotation.y = 0.24; // angled gracefully toward pond center/square
  group.add(bridgeGroup);

  const span = 2.9;
  const width = 1.24;
  const archH = 0.56;
  const deckY = (x) => {
    const nx = x / (span * 0.5);
    return Math.max(0, (1 - nx * nx)) * archH;
  };

  // Sturdy stone-and-timber end abutments sunk cleanly down into pond floor & bank
  [-span * 0.5 - 0.1, span * 0.5 + 0.1].forEach((ax) => {
    const abutment = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.95, width + 0.26),
      rockMat
    );
    abutment.position.set(ax, -0.45, 0);
    abutment.receiveShadow = true;
    abutment.castShadow = true;
    bridgeGroup.add(abutment);

    const abutSnow = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.1, width + 0.3),
      snowSoftMat
    );
    abutSnow.position.set(ax, 0.04, 0);
    abutSnow.receiveShadow = true;
    bridgeGroup.add(abutSnow);
  });

  // Curved arched timber stringer beams underneath
  [-width * 0.44, width * 0.44].forEach((sz) => {
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const x = (t - 0.5) * span;
      pts.push(new THREE.Vector3(x, deckY(x) - 0.04, sz));
    }
    const stringer = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.075, 8, false),
      woodDarkMat
    );
    stringer.castShadow = true;
    stringer.receiveShadow = true;
    bridgeGroup.add(stringer);
  });

  // Individual curved wooden deck planks with subtle snow dusting along sides
  const plankCount = 17;
  const plankGeo = new THREE.BoxGeometry(0.145, 0.055, width);
  for (let i = 0; i < plankCount; i++) {
    const t = i / (plankCount - 1);
    const x = (t - 0.5) * (span - 0.14);
    const y = deckY(x) + 0.03;
    const slope = (-2 * x) / ((span * 0.5) * (span * 0.5)) * archH;

    const plank = new THREE.Mesh(plankGeo, i % 2 === 0 ? woodWarmMat : woodDarkMat);
    plank.position.set(x, y, 0);
    plank.rotation.z = Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);

    if (i % 2 === 0 || i === 0 || i === plankCount - 1) {
      [-width * 0.4, width * 0.4].forEach((edgeZ) => {
        const dust = new THREE.Mesh(
          new THREE.BoxGeometry(0.13, 0.025, 0.18),
          snowSoftMat
        );
        dust.position.set(x, y + 0.035, edgeZ);
        dust.rotation.z = Math.atan(slope);
        bridgeGroup.add(dust);
      });
    }
  }

  // Side handrails, balusters, snow caps, and 4 glowing corner post lanterns
  [-width * 0.5, width * 0.5].forEach((rz) => {
    const railPts = [];
    const postPositions = [-span * 0.5, -span * 0.25, 0, span * 0.25, span * 0.5];
    postPositions.forEach((px, pi) => {
      const py = deckY(px);
      const isCorner = pi === 0 || pi === postPositions.length - 1;
      const postH = isCorner ? 0.88 : 0.66;
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(isCorner ? 0.12 : 0.065, postH + 0.25, isCorner ? 0.12 : 0.065),
        woodDarkMat
      );
      post.position.set(px, py + postH * 0.5 - 0.12, rz);
      post.castShadow = true;
      bridgeGroup.add(post);

      railPts.push(new THREE.Vector3(px, py + 0.66, rz));

      if (isCorner) {
        // Mini glowing amber post lantern
        const capBase = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.05, 0.16),
          ironMat
        );
        capBase.position.set(px, py + postH + 0.02, rz);
        bridgeGroup.add(capBase);

        const globeMat = new THREE.MeshStandardMaterial({
          color: 0xffd584,
          emissive: 0xffb347,
          emissiveIntensity: 1.85,
          roughness: 0.25,
        });
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.14, 0.11),
          globeMat
        );
        glass.position.set(px, py + postH + 0.115, rz);
        bridgeGroup.add(glass);

        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(0.12, 0.09, 4),
          ironMat
        );
        roof.rotation.y = Math.PI * 0.25;
        roof.position.set(px, py + postH + 0.22, rz);
        bridgeGroup.add(roof);

        const roofSnow = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.045, 4),
          snowSoftMat
        );
        roofSnow.rotation.y = Math.PI * 0.25;
        roofSnow.position.set(px, py + postH + 0.255, rz);
        bridgeGroup.add(roofSnow);

        const glow = makeGlowSprite(0xffc966, 0.85, 0.42);
        glow.position.set(px, py + postH + 0.12, rz);
        bridgeGroup.add(glow);
        animatedSprites.push({
          sprite: glow,
          baseOpacity: 0.42,
          baseScale: 0.85,
          speed: 2.3 + rng() * 0.9,
          phase: rng() * Math.PI * 2,
          amp: 0.07,
        });
      }
    });

    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(railCurve, 22, 0.048, 8, false),
      woodDarkMat
    );
    rail.castShadow = true;
    bridgeGroup.add(rail);

    const lowerRailPts = railPts.map((p) => new THREE.Vector3(p.x, p.y - 0.31, p.z));
    const lowerRail = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lowerRailPts), 18, 0.03, 6, false),
      woodWarmMat
    );
    bridgeGroup.add(lowerRail);

    // Snow cap clinging along the arched handrail
    const snowPts = railPts.map((p) => new THREE.Vector3(p.x, p.y + 0.048, p.z));
    const snowRail = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(snowPts), 22, 0.036, 7, false),
      snowSoftMat
    );
    bridgeGroup.add(snowRail);
  });

  // =========================================================================
  // 4. CHARMING SNOWMAN at (5.0, 5.9)
  // =========================================================================
  const snowmanGroup = new THREE.Group();
  snowmanGroup.name = 'snowman';
  const smx = 5.0;
  const smz = 5.9;
  const smBaseY = Math.max(ICE_LEVEL + 0.04, safeGround(smx, smz));
  snowmanGroup.position.set(smx, smBaseY, smz);
  snowmanGroup.rotation.y = -0.58; // faces warmly toward camera & pond
  group.add(snowmanGroup);

  // Packed snow mound plinth extending below ice/terrain so feet never float
  const smMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 18, 12),
    snowSoftMat
  );
  smMound.scale.set(1.25, 0.42, 1.15);
  smMound.position.y = -0.14;
  smMound.receiveShadow = true;
  snowmanGroup.add(smMound);

  // 3 stacked slightly squashed snowballs
  const bottomBall = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), snowMat);
  bottomBall.scale.set(1.06, 0.9, 1.04);
  bottomBall.position.y = 0.36;
  bottomBall.castShadow = true;
  bottomBall.receiveShadow = true;
  snowmanGroup.add(bottomBall);

  const midBall = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), snowMat);
  midBall.scale.set(1.04, 0.92, 1.02);
  midBall.position.y = 0.92;
  midBall.castShadow = true;
  midBall.receiveShadow = true;
  snowmanGroup.add(midBall);

  const headBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), snowMat);
  headBall.position.y = 1.36;
  headBall.castShadow = true;
  headBall.receiveShadow = true;
  snowmanGroup.add(headBall);

  // Carrot nose
  const carrotMat = new THREE.MeshStandardMaterial({
    color: 0xe6681c,
    roughness: 0.65,
  });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.28, 10), carrotMat);
  nose.rotation.x = Math.PI * 0.5;
  nose.position.set(0, 1.35, 0.31);
  snowmanGroup.add(nose);

  // Coal eyes, smile, & buttons
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d24,
    roughness: 0.5,
  });
  [-0.08, 0.08].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), coalMat);
    eye.position.set(ex, 1.43, 0.205);
    snowmanGroup.add(eye);
  });

  // Subtle rosy cheeks
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xf4a6a6,
    roughness: 0.85,
  });
  [-0.125, 0.125].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), cheekMat);
    cheek.scale.set(1.2, 0.75, 0.5);
    cheek.position.set(cx, 1.34, 0.20);
    snowmanGroup.add(cheek);
  });

  for (let i = -2; i <= 2; i++) {
    const pebble = new THREE.Mesh(new THREE.SphereGeometry(0.019, 7, 6), coalMat);
    pebble.position.set(i * 0.048, 1.26 + Math.abs(i) * 0.012, 0.22 - Math.abs(i) * 0.015);
    snowmanGroup.add(pebble);
  }
  [1.03, 0.87, 0.71].forEach((by, i) => {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), coalMat);
    btn.position.set(0, by, i === 2 ? 0.365 : 0.33);
    snowmanGroup.add(btn);
  });

  // Knitted crimson scarf + fluttering tail with cream stripes/fringe
  const scarfCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.068, 10, 22),
    scarfMat
  );
  scarfCollar.rotation.x = Math.PI * 0.5 + 0.08;
  scarfCollar.position.y = 1.18;
  snowmanGroup.add(scarfCollar);

  const scarfStripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.252, 0.018, 6, 20),
    scarfCreamMat
  );
  scarfStripe.rotation.x = Math.PI * 0.5 + 0.08;
  scarfStripe.position.y = 1.185;
  snowmanGroup.add(scarfStripe);

  scarfTailGroup = new THREE.Group();
  scarfTailGroup.position.set(0.18, 1.15, 0.14);
  snowmanGroup.add(scarfTailGroup);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.036), scarfMat);
  tail.position.set(0.04, -0.17, 0.05);
  tail.rotation.set(-0.28, 0.35, 0.22);
  scarfTailGroup.add(tail);

  const tailTrim = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.045, 0.04), scarfCreamMat);
  tailTrim.position.set(0.075, -0.32, 0.095);
  tailTrim.rotation.set(-0.28, 0.35, 0.22);
  scarfTailGroup.add(tailTrim);

  // Tilted dark top hat with antique gold ribbon band & holly sprig
  const hatGroup = new THREE.Group();
  hatGroup.position.set(-0.02, 1.56, 0.01);
  hatGroup.rotation.set(-0.08, 0.12, -0.22);
  snowmanGroup.add(hatGroup);

  const hatMat = new THREE.MeshStandardMaterial({ color: 0x222530, roughness: 0.72 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.035, 18), hatMat);
  hatGroup.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.165, 0.30, 16), hatMat);
  crown.position.y = 0.165;
  crown.castShadow = true;
  hatGroup.add(crown);
  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.172, 0.17, 0.058, 16),
    goldRibbonMat
  );
  hatBand.position.y = 0.065;
  hatGroup.add(hatBand);
  const hatSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.18, 0.032, 16), snowSoftMat);
  hatSnow.position.y = 0.32;
  hatGroup.add(hatSnow);

  // Holly berries on hatband
  [-0.02, 0.025].forEach((hx) => {
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), redRibbonMat);
    berry.position.set(0.16 + hx * 0.2, 0.08, 0.06 + hx);
    hatGroup.add(berry);
  });

  // Twig arms waving cheerfully
  const makeTwigArm = (side) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.31, 0.99, 0.02);
    armGroup.rotation.z = side > 0 ? 0.52 : -0.78;
    armGroup.rotation.y = side > 0 ? -0.18 : 0.22;

    const mainTwig = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.56, 6), barkMat);
    mainTwig.position.set(side * 0.24, 0.04, 0);
    mainTwig.rotation.z = Math.PI * 0.5;
    mainTwig.castShadow = true;
    armGroup.add(mainTwig);

    const finger1 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.016, 0.16, 5), barkMat);
    finger1.position.set(side * 0.52, 0.09, 0.03);
    finger1.rotation.z = side * -0.9;
    armGroup.add(finger1);

    const finger2 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.016, 0.14, 5), barkMat);
    finger2.position.set(side * 0.50, -0.02, -0.02);
    finger2.rotation.z = side * -2.2;
    armGroup.add(finger2);

    return armGroup;
  };
  snowmanGroup.add(makeTwigArm(1), makeTwigArm(-1));

  // =========================================================================
  // 5. VINTAGE WROUGHT-IRON LAMPPOSTS (6 lamps)
  // =========================================================================
  const lampSpecs = [
    { x: 1.3, z: 1.5, rot: 0.4, realLight: true },
    { x: -3.2, z: 1.0, rot: -0.5, realLight: true },
    { x: 3.15, z: -1.05, rot: 2.25, realLight: false },
    { x: -2.35, z: -2.75, rot: -1.5, realLight: false },
    { x: 5.75, z: 3.7, rot: -0.9, realLight: false }, // nudged 0.15m onto shore bank
    { x: -4.6, z: 6.4, rot: 0.65, realLight: false },
  ];

  const lampGlassBaseMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a6,
    emissive: 0xffbf58,
    emissiveIntensity: 1.95,
    roughness: 0.22,
  });

  lampSpecs.forEach((ls, idx) => {
    const ly = safeGround(ls.x, ls.z);
    const lamp = new THREE.Group();
    lamp.name = `lamppost_${idx}`;
    lamp.position.set(ls.x, ly, ls.z);
    lamp.rotation.y = ls.rot;
    group.add(lamp);

    // Pedestal base sunk cleanly into ground
    const baseFoot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.18, 0.72, 10),
      ironMat
    );
    baseFoot.position.y = 0.04;
    baseFoot.castShadow = true;
    lamp.add(baseFoot);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.125, 0.08, 10),
      ironMat
    );
    collar.position.y = 0.42;
    lamp.add(collar);

    // Tapered wrought-iron pole
    const poleH = 2.02;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.062, poleH, 10),
      ironMat
    );
    pole.position.y = 0.44 + poleH * 0.5;
    pole.castShadow = true;
    lamp.add(pole);

    // Ornamental mid ring
    const midRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.014, 6, 12),
      brassMat
    );
    midRing.rotation.x = Math.PI * 0.5;
    midRing.position.y = 1.65;
    lamp.add(midRing);

    // Curved gooseneck scroll bracket arm extending lantern outward
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.32, 0),
      new THREE.Vector3(0.09, 2.52, 0),
      new THREE.Vector3(0.28, 2.54, 0),
      new THREE.Vector3(0.36, 2.40, 0),
    ]);
    const arm = new THREE.Mesh(
      new THREE.TubeGeometry(armCurve, 14, 0.024, 7, false),
      ironMat
    );
    lamp.add(arm);

    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 2.05, 0),
      new THREE.Vector3(0.16, 2.15, 0),
      new THREE.Vector3(0.20, 2.36, 0),
      new THREE.Vector3(0.12, 2.46, 0),
    ]);
    const scroll = new THREE.Mesh(
      new THREE.TubeGeometry(scrollCurve, 12, 0.012, 6, false),
      ironMat
    );
    lamp.add(scroll);

    // Vintage tapered glass lantern cage
    const lx = 0.36;
    const lyLocal = 2.18;
    const cageGroup = new THREE.Group();
    cageGroup.position.set(lx, lyLocal, 0);
    lamp.add(cageGroup);

    const lMat = lampGlassBaseMat.clone();
    const glassCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.24, 4),
      lMat
    );
    glassCore.rotation.y = Math.PI * 0.25;
    cageGroup.add(glassCore);

    const lanternBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.05, 0.06, 4),
      ironMat
    );
    lanternBase.rotation.y = Math.PI * 0.25;
    lanternBase.position.y = -0.145;
    cageGroup.add(lanternBase);

    const lanternRoof = new THREE.Mesh(
      new THREE.ConeGeometry(0.175, 0.14, 4),
      ironMat
    );
    lanternRoof.rotation.y = Math.PI * 0.25;
    lanternRoof.position.y = 0.18;
    cageGroup.add(lanternRoof);

    const lanternSnow = new THREE.Mesh(
      new THREE.ConeGeometry(0.155, 0.065, 4),
      snowSoftMat
    );
    lanternSnow.rotation.y = Math.PI * 0.25;
    lanternSnow.position.y = 0.23;
    cageGroup.add(lanternSnow);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), brassMat);
    finial.position.y = 0.285;
    cageGroup.add(finial);

    // 4 thin iron cage ribs
    for (let r = 0; r < 4; r++) {
      const ra = (r / 4) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.25, 0.014), ironMat);
      rib.position.set(Math.cos(ra) * 0.102, 0, Math.sin(ra) * 0.102);
      cageGroup.add(rib);
    }

    // Soft additive halo sprite
    const halo = makeGlowSprite(0xffcb6b, 1.45, 0.56);
    cageGroup.add(halo);
    animatedSprites.push({
      sprite: halo,
      baseOpacity: 0.56,
      baseScale: 1.45,
      speed: 1.9 + idx * 0.35,
      phase: idx * 1.3,
      amp: 0.08,
    });

    // Subtle warm snow-pool glow on ground beneath lamppost
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 18),
      new THREE.MeshBasicMaterial({
        map: textures.softGlowSprite || null,
        color: 0xffc66d,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pool.rotation.x = -Math.PI * 0.5;
    pool.position.set(lx * 0.5, 0.06, 0);
    lamp.add(pool);

    // Keep mobile super fast: max 2 real PointLights across lamps only when !isMobile
    if (!isMobile && ls.realLight) {
      const pLight = new THREE.PointLight(0xffc972, 2.2, 7.5, 1.8);
      pLight.position.set(0, -0.05, 0);
      cageGroup.add(pLight);
      animatedLights.push({
        light: pLight,
        baseIntensity: 2.2,
        speed: 2.1 + idx * 0.5,
        phase: idx * 1.7,
        amp: 0.22,
      });
    }

    animatedLights.push({
      mat: lMat,
      baseIntensity: 1.95,
      speed: 2.1 + idx * 0.5,
      phase: idx * 1.7,
      amp: 0.16,
    });

    // Compute exact world anchor position
    lamp.updateMatrixWorld(true);
    const anchor = new THREE.Vector3();
    glassCore.getWorldPosition(anchor);
    lampAnchors.push(anchor);
  });

  // =========================================================================
  // 6. FESTIVE WOODEN SLEIGH at (-4.2, 4.8)
  // =========================================================================
  const sleighGroup = new THREE.Group();
  sleighGroup.name = 'wooden_sleigh';
  const slx = -4.2;
  const slz = 4.8;
  const sly = safeGround(slx, slz);
  sleighGroup.position.set(slx, sly, slz);
  sleighGroup.rotation.y = 0.68;
  group.add(sleighGroup);

  // Small snow skid mound beneath runners so sleigh rests firmly on slopes
  const sleighSnowPad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.2, 0.22, 18),
    snowSoftMat
  );
  sleighSnowPad.scale.set(1.2, 1, 0.72);
  sleighSnowPad.position.y = -0.08;
  sleighSnowPad.receiveShadow = true;
  sleighGroup.add(sleighSnowPad);

  // Curved dark forged-iron runners
  [-0.42, 0.42].forEach((rz) => {
    const runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 0.06, rz),
      new THREE.Vector3(-0.45, 0.03, rz),
      new THREE.Vector3(0.45, 0.03, rz),
      new THREE.Vector3(0.84, 0.12, rz),
      new THREE.Vector3(1.06, 0.36, rz),
      new THREE.Vector3(0.96, 0.52, rz),
      new THREE.Vector3(0.84, 0.44, rz),
    ]);
    const runner = new THREE.Mesh(
      new THREE.TubeGeometry(runnerCurve, 28, 0.034, 8, false),
      ironMat
    );
    runner.castShadow = true;
    sleighGroup.add(runner);

    // Vertical runner struts supporting carriage
    [-0.56, 0.0, 0.52].forEach((sx) => {
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 0.26, 6),
        ironMat
      );
      strut.position.set(sx, 0.16, rz);
      sleighGroup.add(strut);
    });
  });

  // Sculpted side panels using ExtrudeGeometry for classic fairy-tale silhouette
  const sleighShape = new THREE.Shape();
  sleighShape.moveTo(-0.78, 0.26);
  sleighShape.lineTo(0.62, 0.26);
  sleighShape.quadraticCurveTo(0.82, 0.34, 0.78, 0.62);
  sleighShape.quadraticCurveTo(0.56, 0.56, 0.32, 0.48);
  sleighShape.lineTo(-0.22, 0.48);
  sleighShape.quadraticCurveTo(-0.56, 0.56, -0.76, 0.88);
  sleighShape.quadraticCurveTo(-0.92, 0.82, -0.84, 0.38);
  sleighShape.closePath();

  const sideGeo = new THREE.ExtrudeGeometry(sleighShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.015,
    bevelSegments: 2,
  });

  [-0.44, 0.385].forEach((sz) => {
    const side = new THREE.Mesh(sideGeo, crimsonLacquerMat);
    side.position.z = sz;
    side.castShadow = true;
    side.receiveShadow = true;
    sleighGroup.add(side);
  });

  // Sleigh floor, backrest, front dashboard, & brass trim
  const sleighFloor = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.06, 0.84),
    woodDarkMat
  );
  sleighFloor.position.set(-0.08, 0.29, 0);
  sleighFloor.receiveShadow = true;
  sleighGroup.add(sleighFloor);

  const sleighBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.64, 0.86),
    crimsonLacquerMat
  );
  sleighBack.position.set(-0.76, 0.58, 0);
  sleighBack.rotation.z = 0.22;
  sleighBack.castShadow = true;
  sleighGroup.add(sleighBack);

  const backTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.90, 8),
    brassMat
  );
  backTrim.rotation.x = Math.PI * 0.5;
  backTrim.position.set(-0.83, 0.89, 0);
  sleighGroup.add(backTrim);

  const frontDash = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.38, 0.86),
    crimsonLacquerMat
  );
  frontDash.position.set(0.68, 0.44, 0);
  frontDash.rotation.z = -0.35;
  sleighGroup.add(frontDash);

  const frontTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.90, 8),
    brassMat
  );
  frontTrim.rotation.x = Math.PI * 0.5;
  frontTrim.position.set(0.76, 0.62, 0);
  sleighGroup.add(frontTrim);

  // Brass side trim rails + rolled cozy blanket
  [-0.455, 0.455].forEach((sz) => {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.028, 0.028),
      brassMat
    );
    trim.position.set(-0.08, 0.48, sz);
    sleighGroup.add(trim);
  });

  const blanket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.10, 0.10, 0.72, 12),
    greenRibbonMat
  );
  blanket.rotation.x = Math.PI * 0.5;
  blanket.position.set(0.28, 0.44, 0);
  sleighGroup.add(blanket);

  // 3 miniature wrapped gifts stacked snugly inside the sleigh
  const sleighGifts = [
    { x: -0.36, y: 0.32, z: -0.14, w: 0.36, h: 0.34, d: 0.34, wrap: 2, rib: goldRibbonMat, rot: 0.25 },
    { x: -0.26, y: 0.32, z: 0.20, w: 0.30, h: 0.26, d: 0.28, wrap: 0, rib: silverRibbonMat, rot: -0.35 },
    { x: -0.31, y: 0.66, z: -0.02, w: 0.26, h: 0.24, d: 0.26, wrap: 3, rib: redRibbonMat, rot: 0.55 },
  ];
  sleighGifts.forEach((sg) => {
    const gBox = createGiftBox({
      w: sg.w,
      h: sg.h,
      d: sg.d,
      wrapMat: wrapMats[sg.wrap % wrapMats.length],
      ribbonMat: sg.rib,
    });
    gBox.position.set(sg.x, sg.y, sg.z);
    gBox.rotation.y = sg.rot;
    sleighGroup.add(gBox);
  });

  // Tiny brass sleigh bell on the front curl
  const sBell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), brassMat);
  sBell.position.set(0.95, 0.47, 0.42);
  sleighGroup.add(sBell);

  // =========================================================================
  // 7. COZY VILLAGE DETAILS
  // =========================================================================

  // 7a. Wooden Signpost reading "2027" at (-2.5, 1.8)
  const signGroup = new THREE.Group();
  signGroup.name = 'signpost_2027';
  const spx = -2.5;
  const spz = 1.8;
  signGroup.position.set(spx, safeGround(spx, spz), spz);
  signGroup.rotation.y = 0.26;
  group.add(signGroup);

  const signPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.088, 2.05, 9),
    woodDarkMat
  );
  signPost.position.y = 0.65;
  signPost.castShadow = true;
  signGroup.add(signPost);

  const postCapSnow = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    snowSoftMat
  );
  postCapSnow.scale.set(1, 0.55, 1);
  postCapSnow.position.y = 1.70;
  signGroup.add(postCapSnow);

  // Main arrow plaque with textures.signpostMap mapped right-side-up on BOTH sides!
  const plaqueTex = textures.signpostMap || null;
  const signPlaqueMat = new THREE.MeshStandardMaterial({
    color: plaqueTex ? 0xffffff : 0x6f4b2f,
    map: plaqueTex,
    roughness: 0.78,
  });

  const signBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.34, 0.06),
    woodDarkMat
  );
  signBody.position.set(0.24, 1.38, 0.06);
  signBody.rotation.z = 0.06;
  signBody.castShadow = true;
  signGroup.add(signBody);

  // Pointed arrow tip
  const tipGeo = new THREE.ConeGeometry(0.22, 0.24, 4);
  tipGeo.rotateZ(-Math.PI * 0.5);
  tipGeo.rotateX(Math.PI * 0.25);
  const tipMesh = new THREE.Mesh(tipGeo, woodDarkMat);
  tipMesh.scale.set(1, 0.85, 0.26);
  tipMesh.position.set(0.80, 1.41, 0.06);
  tipMesh.rotation.z = 0.06;
  signGroup.add(tipMesh);

  // Front & back legible 2027 sign faces
  const faceGeo = new THREE.PlaneGeometry(0.90, 0.30);
  const frontFace = new THREE.Mesh(faceGeo, signPlaqueMat);
  frontFace.position.set(0.24, 1.38, 0.093);
  frontFace.rotation.z = 0.06;
  signGroup.add(frontFace);

  const backFace = new THREE.Mesh(faceGeo, signPlaqueMat);
  backFace.position.set(0.24, 1.38, 0.027);
  backFace.rotation.y = Math.PI;
  backFace.rotation.z = -0.06;
  signGroup.add(backFace);

  // Snow strip resting along top edge of sign
  const signSnow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.036, 0.88, 4, 8),
    snowSoftMat
  );
  signSnow.rotation.z = Math.PI * 0.5 + 0.06;
  signSnow.position.set(0.26, 1.56, 0.06);
  signGroup.add(signSnow);

  // Lower directional wood slat pointing gently toward the frozen pond
  const subSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.20, 0.05),
    woodWarmMat
  );
  subSign.position.set(-0.18, 0.98, 0.05);
  subSign.rotation.set(0, -0.35, -0.05);
  subSign.castShadow = true;
  signGroup.add(subSign);

  // Hanging mini glowing golden bell/lantern under the 2027 sign
  const miniLantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xffe096,
      emissive: 0xffb84a,
      emissiveIntensity: 1.7,
    })
  );
  miniLantern.position.set(0.60, 1.15, 0.06);
  signGroup.add(miniLantern);
  const signGlow = makeGlowSprite(0xffcb6d, 0.65, 0.35);
  signGlow.position.copy(miniLantern.position);
  signGroup.add(signGlow);
  animatedSprites.push({
    sprite: signGlow,
    baseOpacity: 0.35,
    baseScale: 0.65,
    speed: 2.0,
    phase: 0.8,
    amp: 0.07,
  });

  // 7b. Wooden Village Bench overlooking the pond at (3.8, 1.9)
  const benchGroup = new THREE.Group();
  benchGroup.name = 'village_bench';
  const bnx = 3.8;
  const bnz = 1.9;
  benchGroup.position.set(bnx, safeGround(bnx, bnz), bnz);
  // Face toward pond center (1.8, 4.6)
  benchGroup.rotation.y = Math.atan2(POND_CENTER.x - bnx, POND_CENTER.z - bnz);
  group.add(benchGroup);

  // Iron side legs & scrolled armrests
  [-0.54, 0.54].forEach((lx) => {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.52, 0.055), ironMat);
    legF.position.set(lx, 0.14, 0.22);
    benchGroup.add(legF);

    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.90, 0.055), ironMat);
    legB.position.set(lx, 0.32, -0.22);
    legB.rotation.x = -0.14;
    benchGroup.add(legB);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.48), ironMat);
    arm.position.set(lx, 0.54, 0.0);
    benchGroup.add(arm);
  });

  // Slatted seat & backrest
  [-0.12, 0.02, 0.16].forEach((sz) => {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.04, 0.11), woodWarmMat);
    slat.position.set(0, 0.37, sz);
    slat.castShadow = true;
    slat.receiveShadow = true;
    benchGroup.add(slat);
  });
  [0.54, 0.70].forEach((sy, i) => {
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.11, 0.04), woodWarmMat);
    back.position.set(0, sy, -0.20 - i * 0.022);
    back.rotation.x = -0.14;
    back.castShadow = true;
    benchGroup.add(back);
  });

  // Soft snow pillow perched on the corner of the bench
  const benchSnow = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 10, 8),
    snowSoftMat
  );
  benchSnow.scale.set(1.3, 0.22, 0.55);
  benchSnow.position.set(0.22, 0.40, 0.04);
  benchGroup.add(benchSnow);

  const benchRailSnow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.032, 1.05, 4, 8),
    snowSoftMat
  );
  benchRailSnow.rotation.z = Math.PI * 0.5;
  benchRailSnow.position.set(0, 0.76, -0.23);
  benchGroup.add(benchRailSnow);

  // 7c. Snow-capped Split-Rail Wooden Fences
  const buildFence = (points) => {
    const fGroup = new THREE.Group();
    points.forEach((pt, idx) => {
      const py = safeGround(pt.x, pt.z);
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.058, 1.15, 7),
        woodDarkMat
      );
      post.position.set(pt.x, py + 0.15, pt.z);
      post.rotation.set((rng() - 0.5) * 0.06, 0, (rng() - 0.5) * 0.06);
      post.castShadow = true;
      fGroup.add(post);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.072, 8, 6),
        snowSoftMat
      );
      cap.scale.set(1, 0.55, 1);
      cap.position.set(pt.x, py + 0.73, pt.z);
      fGroup.add(cap);

      if (idx < points.length - 1) {
        const next = points[idx + 1];
        const ny = safeGround(next.x, next.z);
        const pA = new THREE.Vector3(pt.x, py, pt.z);
        const pB = new THREE.Vector3(next.x, ny, next.z);
        const segLen = pA.distanceTo(pB);
        const mid = pA.clone().add(pB).multiplyScalar(0.5);

        [0.24, 0.52].forEach((rh, ri) => {
          const rail = new THREE.Mesh(
            new THREE.CylinderGeometry(0.028, 0.032, segLen + 0.06, 6),
            woodWarmMat
          );
          const a3 = pA.clone().setY(pA.y + rh);
          const b3 = pB.clone().setY(pB.y + rh);
          rail.position.set(mid.x, mid.y + rh, mid.z);
          rail.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            b3.clone().sub(a3).normalize()
          );
          rail.castShadow = true;
          fGroup.add(rail);

          if (ri === 1) {
            const sCap = new THREE.Mesh(
              new THREE.CapsuleGeometry(0.025, Math.max(0.1, segLen - 0.14), 3, 6),
              snowSoftMat
            );
            sCap.position.set(mid.x, mid.y + rh + 0.034, mid.z);
            sCap.quaternion.copy(rail.quaternion);
            fGroup.add(sCap);
          }
        });
      }
    });
    group.add(fGroup);
  };

  // Left curve behind sleigh toward bridge
  buildFence([
    { x: -6.2, z: 4.5 },
    { x: -5.3, z: 5.5 },
    { x: -4.1, z: 6.4 },
  ]);
  // Right outer flank beside baker's cottage & path
  buildFence([
    { x: 6.6, z: 4.3 },
    { x: 7.5, z: 3.7 },
    { x: 8.4, z: 2.9 },
  ]);
  // Cozy ridge rail flanking the hillside cabin path (keeps cobblestone path open!)
  buildFence([
    { x: -1.75, z: -6.2 },
    { x: -0.75, z: -6.1 },
  ]);
  buildFence([
    { x: 1.4, z: -6.0 },
    { x: 2.5, z: -6.25 },
  ]);

  // 7d. Stacked Firewood Piles + Chopping Stump near cottages
  const buildWoodpile = (wx, wz, rotY) => {
    const wy = safeGround(wx, wz);
    const wp = new THREE.Group();
    wp.position.set(wx, wy, wz);
    wp.rotation.y = rotY;
    group.add(wp);

    const logGeo = new THREE.CylinderGeometry(0.075, 0.082, 0.56, 8);
    logGeo.rotateX(Math.PI * 0.5);
    const endMat = new THREE.MeshStandardMaterial({ color: 0xc2996a, roughness: 0.85 });
    const rows = [4, 3, 2];
    rows.forEach((cnt, ri) => {
      for (let i = 0; i < cnt; i++) {
        const log = new THREE.Mesh(logGeo, [barkMat, endMat, endMat]);
        log.position.set((i - (cnt - 1) * 0.5) * 0.155, 0.06 + ri * 0.125, 0);
        log.rotation.z = (rng() - 0.5) * 0.14;
        log.castShadow = true;
        log.receiveShadow = true;
        wp.add(log);
      }
    });

    const snowTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 7),
      snowSoftMat
    );
    snowTop.scale.set(1.2, 0.25, 1.0);
    snowTop.position.set(0, 0.39, 0);
    wp.add(snowTop);
  };

  buildWoodpile(-5.2, 3.1, 0.45);
  buildWoodpile(6.5, 0.25, -0.45);

  // Chopping stump next to left woodpile with a cute miniature axe
  const stx = -4.65;
  const stz = 3.25;
  const stumpGroup = new THREE.Group();
  stumpGroup.position.set(stx, safeGround(stx, stz), stz);
  group.add(stumpGroup);

  const stump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 0.48, 10),
    [
      barkMat,
      new THREE.MeshStandardMaterial({ color: 0xc59a6d, roughness: 0.85 }),
      barkMat,
    ]
  );
  stump.position.y = 0.06;
  stump.castShadow = true;
  stumpGroup.add(stump);

  const axeHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.02, 0.42, 6),
    woodWarmMat
  );
  axeHandle.position.set(0.05, 0.42, 0);
  axeHandle.rotation.z = -0.52;
  stumpGroup.add(axeHandle);

  const axeBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.09, 0.022),
    ironMat
  );
  axeBlade.position.set(-0.04, 0.30, 0);
  axeBlade.rotation.z = -0.52;
  stumpGroup.add(axeBlade);

  // 7e. Glowing little snow-dusted ground lanterns beside the square & path
  const groundLanternCoords = [
    { x: 0.65, z: 0.45 },
    { x: -2.2, z: 0.95 },
    { x: 0.35, z: -1.95 },
    { x: 0.55, z: 2.35 },
    { x: -2.95, z: 3.15 },
    { x: 4.35, z: 4.65 },
    { x: -3.7, z: 5.55 },
  ];

  groundLanternCoords.forEach((lc, i) => {
    const gy = safeGround(lc.x, lc.z);
    const gl = new THREE.Group();
    gl.position.set(lc.x, gy, lc.z);
    group.add(gl);

    const gBase = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.07, 0.19), ironMat);
    gBase.position.y = 0.015;
    gl.add(gBase);

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffd98a,
      emissive: 0xffb648,
      emissiveIntensity: 1.75,
      roughness: 0.25,
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.17, 6), coreMat);
    core.position.y = 0.135;
    gl.add(core);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.09, 6), ironMat);
    cap.position.y = 0.26;
    gl.add(cap);

    const capSnow = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.04, 6), snowSoftMat);
    capSnow.position.y = 0.295;
    gl.add(capSnow);

    const halo = makeGlowSprite(0xffc966, 0.68, 0.36);
    halo.position.y = 0.14;
    gl.add(halo);

    animatedLights.push({
      mat: coreMat,
      baseIntensity: 1.75,
      speed: 2.2 + i * 0.3,
      phase: i * 1.4,
      amp: 0.18,
    });
    animatedSprites.push({
      sprite: halo,
      baseOpacity: 0.36,
      baseScale: 0.68,
      speed: 2.2 + i * 0.3,
      phase: i * 1.4,
      amp: 0.07,
    });
  });

  // 7f. Snow-dusted granite boulders framing the pond shoreline
  const rockSpecs = [
    { x: -1.1, z: 5.9, sx: 0.42, sy: 0.28, sz: 0.35 },
    { x: -0.5, z: 6.2, sx: 0.26, sy: 0.20, sz: 0.24 },
    { x: 3.9, z: 6.6, sx: 0.46, sy: 0.30, sz: 0.36 },
    { x: 5.4, z: 4.5, sx: 0.38, sy: 0.26, sz: 0.32 },
    { x: -2.4, z: 5.3, sx: 0.32, sy: 0.24, sz: 0.28 },
    { x: 2.6, z: 2.0, sx: 0.28, sy: 0.19, sz: 0.24 },
  ];

  rockSpecs.forEach((rk, i) => {
    const ry = Math.max(ICE_LEVEL - 0.04, safeGround(rk.x, rk.z));
    const rGroup = new THREE.Group();
    rGroup.position.set(rk.x, ry, rk.z);
    rGroup.rotation.y = i * 1.1;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), rockMat);
    boulder.scale.set(rk.sx, rk.sy, rk.sz);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    rGroup.add(boulder);

    const rSnow = new THREE.Mesh(new THREE.SphereGeometry(0.92, 10, 8), snowSoftMat);
    rSnow.scale.set(rk.sx * 0.94, rk.sy * 0.48, rk.sz * 0.92);
    rSnow.position.y = rk.sy * 0.56;
    rGroup.add(rSnow);
    group.add(rGroup);
  });

  // =========================================================================
  // ANIMATION LOOP
  // =========================================================================
  const tempColor = new THREE.Color();

  function update(elapsed, dt) {
    const safeDt = Math.min(0.05, Math.max(0.008, Number.isFinite(dt) ? dt : 0.016));
    const lerpFast = 1 - Math.exp(-safeDt * 10);
    const lerpLid = 1 - Math.exp(-safeDt * 8.5);

    // 1. Twinkling instanced fairy-light bulbs (hero tree & lit pines)
    for (let g = 0; g < twinklingBulbGroups.length; g++) {
      const grp = twinklingBulbGroups[g];
      const count = grp.baseColors.length;
      for (let i = 0; i < count; i++) {
        const wave = 0.78 + 0.28 * Math.sin(elapsed * grp.speeds[i] + grp.phases[i]);
        tempColor.copy(grp.baseColors[i]).multiplyScalar(wave);
        grp.mesh.setColorAt(i, tempColor);
      }
      if (grp.mesh.instanceColor) {
        grp.mesh.instanceColor.needsUpdate = true;
      }
    }

    // 2. Radiant star topper gentle breathing halo & subtle shimmer rotation
    if (starTopperGroup) {
      const pulse = 1.0 + 0.085 * Math.sin(elapsed * 2.1);
      starTopperGroup.rotation.y = Math.sin(elapsed * 0.35) * 0.14;
      if (starHaloSprites[0]) {
        starHaloSprites[0].scale.setScalar(2.2 * pulse);
        starHaloSprites[0].material.opacity = 0.48 + 0.11 * Math.sin(elapsed * 2.4);
      }
      if (starHaloSprites[1]) {
        starHaloSprites[1].scale.setScalar(1.05 * (1.0 + 0.05 * Math.sin(elapsed * 3.3 + 0.6)));
        starHaloSprites[1].material.opacity = 0.60 + 0.10 * Math.cos(elapsed * 3.1);
      }
    }

    // 3. Lamppost & ground lantern warm flicker
    for (let i = 0; i < animatedLights.length; i++) {
      const item = animatedLights[i];
      const flicker =
        Math.sin(elapsed * item.speed + item.phase) * 0.65 +
        Math.sin(elapsed * item.speed * 2.3 + item.phase * 1.4) * 0.35;
      if (item.light) {
        item.light.intensity = item.baseIntensity + flicker * item.amp;
      }
      if (item.mat) {
        item.mat.emissiveIntensity = item.baseIntensity + flicker * item.amp;
      }
    }

    for (let i = 0; i < animatedSprites.length; i++) {
      const item = animatedSprites[i];
      const wave = Math.sin(elapsed * item.speed + item.phase);
      item.sprite.material.opacity = item.baseOpacity + wave * item.amp;
      const s = item.baseScale * (1.0 + wave * 0.045);
      item.sprite.scale.set(s, s, 1);
    }

    // 4. Gentle winter breeze swaying snowman's scarf tail
    if (scarfTailGroup) {
      scarfTailGroup.rotation.z = 0.05 + Math.sin(elapsed * 1.8) * 0.08;
      scarfTailGroup.rotation.x = Math.cos(elapsed * 1.3) * 0.04;
    }

    // 5. Interactive gifts: alive base pulse, hover lift/scale, smooth lid pop-open + inner golden glow
    for (let i = 0; i < giftItems.length; i++) {
      const item = giftItems[i];
      const openTarget = item.isOpen ? 1 : 0;
      const hoverTarget = hoveredGiftIndex === i ? 1 : 0;

      item.openProgress += (openTarget - item.openProgress) * lerpLid;
      item.hoverProgress += (hoverTarget - item.hoverProgress) * lerpFast;

      // Subtle playful overshoot curve when opening lid
      const op = item.openProgress;
      const lidLift = Math.sin(Math.min(1, op) * Math.PI) * 0.095 + op * 0.035;
      item.lidPivot.rotation.x = -op * 1.98;
      item.lidPivot.position.y = item.lidBaseY + lidLift;

      // Warm inner light & halo rising out of opened box
      const pulse = 0.88 + 0.16 * Math.sin(elapsed * 4.2 + item.phase);
      item.innerCoreMat.emissiveIntensity = op * 2.15 * pulse;
      item.innerHaloMat.opacity = op * 0.72 * pulse;
      const hScale = 0.72 + op * (0.62 + 0.08 * Math.sin(elapsed * 3.6 + item.phase));
      item.innerHalo.scale.set(hScale, hScale, 1);
      item.innerHalo.position.y = item.lidBaseY + 0.14 + op * 0.18;

      // Hover bob & crisp tactile lift/scale
      const idleBob = item.visited ? 0 : Math.max(0, Math.sin(elapsed * 2.2 + item.phase)) * 0.012;
      const hoverLift = item.hoverProgress * 0.085;
      item.bodyWrapGroup.position.y = hoverLift + idleBob;
      const s = 1.0 + item.hoverProgress * 0.10 + op * 0.04;
      item.bodyWrapGroup.scale.setScalar(s);

      // Soft breathing base halo: golden invite (unopened) vs serene pearl-gold (visited)
      const breath = 0.5 + 0.5 * Math.sin(elapsed * 2.3 + item.phase);
      if (item.isOpen) {
        item.baseGlowMat.color.setHex(0xffdb80);
        item.baseGlowMat.opacity = 0.58 + 0.12 * breath;
        item.baseGlow.scale.setScalar(1.22);
      } else if (item.visited) {
        item.baseGlowMat.color.setHex(0xeef3ff);
        item.baseGlowMat.opacity = 0.14 + 0.08 * breath + item.hoverProgress * 0.25;
        item.baseGlow.scale.setScalar(0.95 + item.hoverProgress * 0.2);
      } else {
        item.baseGlowMat.color.setHex(0xffcf70);
        item.baseGlowMat.opacity = 0.26 + 0.17 * breath + item.hoverProgress * 0.26;
        item.baseGlow.scale.setScalar(0.96 + 0.12 * breath + item.hoverProgress * 0.18);
      }
    }
  }

  return {
    group,
    heroTreeTop,
    lampAnchors,
    giftHitboxes,
    giftCount: giftItems.length,
    getGiftWorldPos,
    openGift,
    closeGift,
    setHoveredGift,
    isGiftOpened,
    getAllGiftWorldPositions,
    update,
  };
}
