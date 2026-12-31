import * as THREE from 'three';

export const ISLAND_RADIUS = 13.5;
export const POND_CENTER = { x: 1.8, z: 4.6 };
export const POND_RX = 4.0;
export const POND_RZ = 2.6;
export const ICE_LEVEL = 0.08;

const SQUARE_CENTER = { x: -0.8, z: -0.4 };

// Cottage flat-pad anchors so no corner floats awkwardly
const COTTAGE_PADS = [
  { x: -4.6, z: -4.4, r: 2.7, h: 0.86 }, // Grand Alpine Lodge
  { x: 4.8, z: -3.6, r: 2.4, h: 0.74 },  // Red Nordic Cottage
  { x: -6.8, z: 1.6, r: 2.3, h: 0.56 },  // Blue-Slate Cottage
  { x: 7.4, z: 1.8, r: 2.4, h: 0.60 },   // Warm Cream Baker's Cottage
  { x: 0.6, z: -7.8, r: 2.2, h: 1.56 },  // Elevated Hillside Cabin
];

// Smooth winding paths connecting village square to cottages & bridge
const PATH_DEFS = [
  // Square -> Bridge edge
  [
    [-0.8, -0.4],
    [-1.4, 1.3],
    [-1.9, 2.7],
    [-1.8, 4.1],
  ],
  // Square -> Grand Alpine Lodge
  [
    [-0.8, -0.4],
    [-2.0, -1.4],
    [-3.1, -2.3],
    [-3.8, -3.1],
  ],
  // Square -> Red Nordic Cottage
  [
    [-0.8, -0.4],
    [1.1, -1.1],
    [2.6, -1.8],
    [3.7, -2.6],
  ],
  // Square -> Blue-Slate Cottage
  [
    [-0.8, -0.4],
    [-2.6, 0.2],
    [-4.1, 0.9],
    [-5.3, 1.4],
  ],
  // Square -> Baker's Cottage
  [
    [-0.8, -0.4],
    [1.4, 0.2],
    [3.4, 1.1],
    [5.5, 1.6],
  ],
  // Square -> Hillside Cabin approach
  [
    [-0.8, -0.4],
    [-0.4, -2.3],
    [0.0, -4.4],
    [0.5, -6.2],
  ],
];

const PATH_CURVES = PATH_DEFS.map((pts) =>
  new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)))
);

// Pre-sampled dense points for fast isOnPath queries
const PATH_SAMPLES = [];
for (const curve of PATH_CURVES) {
  const pts = curve.getPoints(36);
  for (const p of pts) {
    PATH_SAMPLES.push({ x: p.x, z: p.z });
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function pondNormalizedDist(x, z) {
  const dx = (x - POND_CENTER.x) / POND_RX;
  const dz = (z - POND_CENTER.z) / POND_RZ;
  return Math.sqrt(dx * dx + dz * dz);
}

export function isOnPond(x, z, padding = 0) {
  const rx = Math.max(0.2, POND_RX + padding);
  const rz = Math.max(0.2, POND_RZ + padding);
  const dx = (x - POND_CENTER.x) / rx;
  const dz = (z - POND_CENTER.z) / rz;
  return dx * dx + dz * dz <= 1.0;
}

export function isOnPath(x, z) {
  // Central village square circle around hero tree
  const sdx = x - SQUARE_CENTER.x;
  const sdz = z - SQUARE_CENTER.z;
  const sqDist = Math.hypot(sdx, sdz);
  if (sqDist <= 2.35) return true;

  const halfWidthSq = 0.72 * 0.72;
  for (let i = 0; i < PATH_SAMPLES.length; i++) {
    const p = PATH_SAMPLES[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz <= halfWidthSq) {
      return true;
    }
  }
  return false;
}

export function getTerrainHeight(x, z) {
  const r = Math.hypot(x, z);

  // Base softly undulating plateau
  let h = 0.36;

  // Scenic back ridge rising gracefully behind village (z < -1.5)
  const backSlope = smoothstep(-0.8, -10.8, z);
  const centerBias = 1.0 - smoothstep(1.0, 12.2, Math.abs(x) * 0.85);
  h += backSlope * (1.28 + 0.56 * centerBias);

  // Secondary shoulder hills framing back-left and back-right pines
  const dLeftHill = Math.hypot(x + 8.6, z + 6.4);
  h += (1.0 - smoothstep(0.0, 5.8, dLeftHill)) * 0.85;

  const dRightHill = Math.hypot(x - 8.4, z + 5.8);
  h += (1.0 - smoothstep(0.0, 5.6, dRightHill)) * 0.72;

  // Gentle flank knolls for outer cottages
  const dLeftKnoll = Math.hypot(x + 6.8, z - 1.6);
  h += (1.0 - smoothstep(0.0, 4.4, dLeftKnoll)) * 0.24;

  const dRightKnoll = Math.hypot(x - 7.4, z - 1.8);
  h += (1.0 - smoothstep(0.0, 4.6, dRightKnoll)) * 0.26;

  // Soft organic snow rolls
  const wave =
    Math.sin(x * 0.36 + z * 0.22) * 0.08 +
    Math.cos(x * 0.25 - z * 0.41) * 0.065 +
    Math.sin((x + z) * 0.62) * 0.025;
  h += wave * (1.0 - smoothstep(10.5, ISLAND_RADIUS, r));

  // Level the village square plateau around (-0.8, -0.4)
  const dSq = Math.hypot(x - SQUARE_CENTER.x, z - SQUARE_CENTER.z);
  const sqBlend = 1.0 - smoothstep(1.8, 3.9, dSq);
  h = lerp(h, 0.35 + Math.sin(x * 0.9) * 0.015, sqBlend * 0.88);

  // Gently level cottage foundation pads so houses sit naturally
  for (let i = 0; i < COTTAGE_PADS.length; i++) {
    const pad = COTTAGE_PADS[i];
    const dp = Math.hypot(x - pad.x, z - pad.z);
    if (dp < pad.r * 1.65) {
      const b = 1.0 - smoothstep(pad.r * 0.62, pad.r * 1.55, dp);
      h = lerp(h, pad.h, b * 0.86);
    }
  }

  // Smooth carved pond depression centered at POND_CENTER
  const pd = pondNormalizedDist(x, z);
  if (pd < 1.38) {
    // Crisp gentle snowy rim bank dipping inside pond to -0.26
    const bankLift =
      (1.0 - smoothstep(0.95, 1.38, pd)) * smoothstep(0.86, 1.06, pd) * 0.14;
    const basin = 1.0 - smoothstep(0.68, 1.08, pd);
    h = lerp(h + bankLift, -0.26, basin);
  }

  // Graceful rim roll-off down to 0.0 at ISLAND_RADIUS
  const rimT = smoothstep(11.1, ISLAND_RADIUS, r);
  h = lerp(h, 0.0, rimT * rimT * (1.15 - 0.15 * rimT));

  if (r >= ISLAND_RADIUS) {
    h = 0.0;
  }

  return h;
}

function getTerrainNormal(x, z, target) {
  const eps = 0.14;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  target.set(hL - hR, 2 * eps, hD - hU).normalize();
  return target;
}

function buildPolarTerrainGeometry(radialSegs, ringSegs) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const nrm = new THREE.Vector3();
  const cCool = new THREE.Color(0xb8cde8);    // recessed/outer shadow blue
  const cSnow = new THREE.Color(0xf4f7fc);    // powdery crisp winter snow
  const cWarm = new THREE.Color(0xfff1dd);    // subtle warm hearth bias near square
  const tmpColor = new THREE.Color();

  for (let ri = 0; ri <= ringSegs; ri++) {
    const t = ri / ringSegs;
    // Denser rings around pond/rim for crisp shoreline & rim roll-off
    const r = ISLAND_RADIUS * (0.62 * t + 0.38 * t * t);
    for (let ai = 0; ai <= radialSegs; ai++) {
      const ang = (ai / radialSegs) * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const y = getTerrainHeight(x, z);

      positions.push(x, y, z);
      getTerrainNormal(x, z, nrm);
      normals.push(nrm.x, nrm.y, nrm.z);

      // Planar world UVs for crisp uniform snow ripple scale
      uvs.push(x * 0.22 + 0.5, z * 0.22 + 0.5);

      // Ambient vertex tint: cool in pond basin / outer rim, bright on crests, warm near square
      const crest = clamp((y - 0.12) / 1.5, 0, 1);
      tmpColor.copy(cCool).lerp(cSnow, 0.52 + crest * 0.46);

      const pd = pondNormalizedDist(x, z);
      if (pd < 1.15) {
        const pondCool = 1.0 - smoothstep(0.65, 1.15, pd);
        tmpColor.lerp(new THREE.Color(0x88adc9), pondCool * 0.52);
      }

      const dSq = Math.hypot(x - SQUARE_CENTER.x, z - SQUARE_CENTER.z);
      const warmAmt = (1.0 - smoothstep(0.8, 5.2, dSq)) * 0.34;
      tmpColor.lerp(cWarm, warmAmt);

      // Slight cool ambient vignette right at outer lip
      const rimCool = smoothstep(11.6, ISLAND_RADIUS, r) * 0.38;
      tmpColor.lerp(cCool, rimCool);

      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  const stride = radialSegs + 1;
  for (let ri = 0; ri < ringSegs; ri++) {
    for (let ai = 0; ai < radialSegs; ai++) {
      const a = ri * stride + ai;
      const b = a + 1;
      const c = (ri + 1) * stride + ai;
      const d = c + 1;
      // Upward-facing winding (+Y)
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function buildCobbleRibbonGeometry(curve, halfWidth = 0.62, segments = 44) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const cEdge = new THREE.Color(0xcfdce9);
  const cMid = new THREE.Color(0xffffff);

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const p = curve.getPoint(u);
    const tangent = curve.getTangent(u);
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-6) tangent.set(0, 0, 1);
    tangent.normalize();
    side.crossVectors(tangent, up).normalize();

    // Gently flare at start/end and pinch slightly near cabin ends
    const taper =
      0.86 +
      0.16 * Math.sin(u * Math.PI) +
      (i < 5 ? (5 - i) * 0.04 : 0);
    const hw = halfWidth * taper;

    // 3 vertices across width for subtle rounded crown hugging terrain
    const offsets = [-hw, 0, hw];
    for (let j = 0; j < 3; j++) {
      const off = offsets[j];
      const vx = p.x + side.x * off;
      const vz = p.z + side.z * off;
      const lift = j === 1 ? 0.045 : 0.012;
      const vy = getTerrainHeight(vx, vz) + lift;
      positions.push(vx, vy, vz);
      uvs.push(j * 0.5, u * (curve.getLength() * 0.62));
      const c = j === 1 ? cMid : cEdge;
      colors.push(c.r, c.g, c.b);
    }
  }

  for (let i = 0; i < segments; i++) {
    const row = i * 3;
    const next = (i + 1) * 3;
    indices.push(row, row + 1, next);
    indices.push(row + 1, next + 1, next);
    indices.push(row + 1, row + 2, next + 1);
    indices.push(row + 2, next + 2, next + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSquarePlazaGeometry(radius = 2.45, radialSegs = 48, ringSegs = 6) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let ri = 0; ri <= ringSegs; ri++) {
    const t = ri / ringSegs;
    const r = radius * t;
    const crown = (1 - t * t) * 0.045 + 0.015;
    for (let ai = 0; ai <= radialSegs; ai++) {
      const ang = (ai / radialSegs) * Math.PI * 2;
      const wobble = 1 + Math.sin(ang * 5) * 0.035 + Math.cos(ang * 3) * 0.025;
      const x = SQUARE_CENTER.x + Math.cos(ang) * r * wobble;
      const z = SQUARE_CENTER.z + Math.sin(ang) * r * wobble;
      const y = getTerrainHeight(x, z) + crown;

      positions.push(x, y, z);
      uvs.push((x - SQUARE_CENTER.x) * 0.45, (z - SQUARE_CENTER.z) * 0.45);
      const shade = 1.0 - t * 0.16;
      colors.push(shade, shade * 1.01, Math.min(1, shade * 1.04));
    }
  }

  const stride = radialSegs + 1;
  for (let ri = 0; ri < ringSegs; ri++) {
    for (let ai = 0; ai < radialSegs; ai++) {
      const a = ri * stride + ai;
      const b = a + 1;
      const c = (ri + 1) * stride + ai;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedPlaqueMesh(plaqueTex, brassMat) {
  const plaqueGroup = new THREE.Group();

  // Matches the pedestal waist contour at y = -1.85 .. -0.60
  const rTop = 13.08;
  const rBot = 12.68;
  const height = 1.24;
  const thetaLen = 0.46; // ~26.4 deg arc facing +Z
  const thetaStart = -thetaLen * 0.5;

  // Curved brass backing frame slightly wider/taller
  const frameGeo = new THREE.CylinderGeometry(
    rTop + 0.05,
    rBot + 0.05,
    height + 0.14,
    28,
    1,
    true,
    thetaStart - 0.015,
    thetaLen + 0.03
  );
  const frameMesh = new THREE.Mesh(frameGeo, brassMat);
  frameMesh.position.y = -1.24;
  plaqueGroup.add(frameMesh);

  // Inner engraved 2027 plate
  const plateGeo = new THREE.CylinderGeometry(
    rTop + 0.085,
    rBot + 0.085,
    height,
    28,
    1,
    true,
    thetaStart,
    thetaLen
  );
  const plateMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    roughness: 0.30,
    metalness: 0.70,
    emissive: new THREE.Color(0xe5b254),
    emissiveMap: plaqueTex,
    emissiveIntensity: 0.56,
  });
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.y = -1.24;
  plaqueGroup.add(plateMesh);

  // 4 delicate brass corner rivets for heirloom craft
  const rivetGeo = new THREE.SphereGeometry(0.065, 10, 8);
  const rivetSpecs = [
    [thetaStart + 0.026, -0.74, rTop + 0.08],
    [-thetaStart - 0.026, -0.74, rTop + 0.08],
    [thetaStart + 0.026, -1.74, rBot + 0.09],
    [-thetaStart - 0.026, -1.74, rBot + 0.09],
  ];
  for (const [theta, ry, rr] of rivetSpecs) {
    const rivet = new THREE.Mesh(rivetGeo, brassMat);
    rivet.position.set(Math.sin(theta) * rr, ry, Math.cos(theta) * rr);
    plaqueGroup.add(rivet);
  }

  return { plaqueGroup, plateMat };
}

function buildPedestal(textures, radialSegs) {
  const pedestal = new THREE.Group();
  pedestal.name = 'keepsake-pedestal';

  const darkWalnutMat = new THREE.MeshStandardMaterial({
    map: textures.woodDarkMap,
    color: 0x8f664a,
    roughness: 0.38,
    metalness: 0.08,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    map: textures.brassMap,
    color: 0xf4d180,
    roughness: 0.28,
    metalness: 0.86,
    emissive: new THREE.Color(0x523710),
    emissiveIntensity: 0.16,
  });

  // 1. Subtle frosty rock lip tucking island rim cleanly into the upper brass bezel
  const cliffGeo = new THREE.CylinderGeometry(13.48, 13.38, 0.42, radialSegs, 1, true);
  const cliffMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWallMap,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.06,
    color: 0x9aaec4,
    roughness: 0.88,
    metalness: 0.02,
  });
  const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
  cliffMesh.position.y = -0.14;
  cliffMesh.receiveShadow = true;
  pedestal.add(cliffMesh);

  // 2. Sculpted heirloom dark-walnut LatheGeometry body (bottom-to-top for outward normals)
  const walnutProfile = [
    new THREE.Vector2(0.0, -3.48),
    new THREE.Vector2(12.84, -3.48),
    new THREE.Vector2(13.06, -3.34),
    new THREE.Vector2(13.04, -3.02),
    new THREE.Vector2(12.82, -2.56),
    new THREE.Vector2(12.48, -2.28),
    new THREE.Vector2(12.22, -2.14),
    new THREE.Vector2(12.56, -1.86),
    new THREE.Vector2(12.82, -1.16),
    new THREE.Vector2(13.06, -0.68),
    new THREE.Vector2(13.35, -0.56),
    new THREE.Vector2(13.68, -0.44),
    new THREE.Vector2(13.72, -0.26),
    new THREE.Vector2(13.52, -0.18),
  ];
  const walnutGeo = new THREE.LatheGeometry(walnutProfile, radialSegs);
  const walnutMesh = new THREE.Mesh(walnutGeo, darkWalnutMat);
  walnutMesh.receiveShadow = true;
  walnutMesh.castShadow = false;
  pedestal.add(walnutMesh);

  // 3. Upper brushed-brass bezel ring framing the snow diorama edge (bottom-to-top outward)
  const upperRimProfile = [
    new THREE.Vector2(13.48, -0.26),
    new THREE.Vector2(13.76, -0.28),
    new THREE.Vector2(13.86, -0.18),
    new THREE.Vector2(13.84, -0.02),
    new THREE.Vector2(13.68, 0.05),
    new THREE.Vector2(13.42, 0.04),
  ];
  const upperRimGeo = new THREE.LatheGeometry(upperRimProfile, radialSegs);
  const upperRim = new THREE.Mesh(upperRimGeo, brassMat);
  upperRim.receiveShadow = true;
  pedestal.add(upperRim);

  // 4. Mid brushed-brass pinstripe trim ring
  const midTrimGeo = new THREE.TorusGeometry(12.28, 0.08, 12, radialSegs);
  midTrimGeo.rotateX(Math.PI / 2);
  const midTrim = new THREE.Mesh(midTrimGeo, brassMat);
  midTrim.position.y = -2.16;
  pedestal.add(midTrim);

  // 5. Lower brushed-brass plinth foot (bottom-to-top outward)
  const footProfile = [
    new THREE.Vector2(12.40, -3.58),
    new THREE.Vector2(12.92, -3.58),
    new THREE.Vector2(13.16, -3.52),
    new THREE.Vector2(13.18, -3.36),
    new THREE.Vector2(13.05, -3.30),
  ];
  const footGeo = new THREE.LatheGeometry(footProfile, radialSegs);
  const footMesh = new THREE.Mesh(footGeo, brassMat);
  pedestal.add(footMesh);

  // 6. Midnight-blue velvet felt ring under the base
  const velvetGeo = new THREE.CylinderGeometry(12.82, 12.74, 0.08, radialSegs);
  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0x0f2042,
    roughness: 0.96,
    metalness: 0.0,
  });
  const velvet = new THREE.Mesh(velvetGeo, velvetMat);
  velvet.position.y = -3.60;
  pedestal.add(velvet);

  // 7. Curved front engraved brass plaque reading 2027 facing +Z
  const { plaqueGroup, plateMat } = buildCurvedPlaqueMesh(textures.plaque2027Map, brassMat);
  pedestal.add(plaqueGroup);

  return { pedestal, plateMat };
}

function buildPondDrifts(snowMat) {
  const drifts = new THREE.Group();
  drifts.name = 'snow-drifts';

  const sphereGeo = new THREE.SphereGeometry(1, 14, 10);

  // Soft low snow swells blended deeply into the pond shoreline (bridge landing left open)
  const pondAngles = [0.22, 0.72, 1.24, 1.82, 3.68, 4.25, 4.82, 5.42, 5.90];
  for (let i = 0; i < pondAngles.length; i++) {
    const a = pondAngles[i];
    const px = POND_CENTER.x + Math.cos(a) * (POND_RX * 1.10);
    const pz = POND_CENTER.z + Math.sin(a) * (POND_RZ * 1.12);
    const py = getTerrainHeight(px, pz);
    const drift = new THREE.Mesh(sphereGeo, snowMat);
    const sx = 0.72 + (i % 3) * 0.16; // radial half-extent (gentle slope)
    const sz = 1.05 + ((i + 1) % 3) * 0.24; // wide tangential sweep
    const sy = 0.14 + (i % 2) * 0.03;
    drift.scale.set(sx, sy, sz);
    drift.position.set(px, py - 0.09, pz);
    drift.rotation.y = -Math.atan2(Math.sin(a) / POND_RZ, Math.cos(a) / POND_RX);
    drift.receiveShadow = true;
    drifts.add(drift);
  }

  // Subtle wide snow swells tucked cleanly INSIDE the upper brass bezel rim
  const rimCount = 20;
  for (let i = 0; i < rimCount; i++) {
    const a = (i / rimCount) * Math.PI * 2 + 0.14;
    const r = ISLAND_RADIUS - 1.65 - (i % 3) * 0.35; // 11.15..11.85
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    // Keep front-center vista sleek & unobstructed
    if (z > 8.6 && Math.abs(x) < 4.0) continue;
    const y = getTerrainHeight(x, z);
    const drift = new THREE.Mesh(sphereGeo, snowMat);
    const sx = 0.68 + (i % 2) * 0.16; // max outer reach <= 12.69 (< 13.42 rim)
    const sz = 1.25 + (i % 3) * 0.34;
    const sy = 0.14 + (i % 2) * 0.03;
    drift.scale.set(sx, sy, sz);
    drift.position.set(x, y - 0.09, z);
    drift.rotation.y = -a;
    drift.receiveShadow = true;
    drifts.add(drift);
  }

  return drifts;
}

export function createTerrain(textures, options = {}) {
  const isMobile = Boolean(options.isMobile);
  const group = new THREE.Group();
  group.name = 'winter-terrain';

  // 1. Main high-resolution sculpted snow island
  const radialSegs = isMobile ? 84 : 128;
  const ringSegs = isMobile ? 38 : 54;
  const snowGeo = buildPolarTerrainGeometry(radialSegs, ringSegs);
  const snowMat = new THREE.MeshStandardMaterial({
    map: textures.snowMap,
    bumpMap: textures.snowBump,
    bumpScale: 0.055,
    vertexColors: true,
    roughness: 0.80,
    metalness: 0.02,
  });
  const snowMesh = new THREE.Mesh(snowGeo, snowMat);
  snowMesh.receiveShadow = true;
  snowMesh.castShadow = false;
  snowMesh.name = 'snow-island';
  group.add(snowMesh);

  // 2. Curved snow-dusted cobblestone path ribbons & central village plaza
  const cobbleMat = new THREE.MeshStandardMaterial({
    map: textures.cobbleMap,
    bumpMap: textures.cobbleBump,
    bumpScale: 0.045,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const plazaGeo = buildSquarePlazaGeometry(2.42, isMobile ? 32 : 48, 6);
  const plazaMesh = new THREE.Mesh(plazaGeo, cobbleMat);
  plazaMesh.receiveShadow = true;
  plazaMesh.name = 'village-square-cobble';
  group.add(plazaMesh);

  for (let i = 0; i < PATH_CURVES.length; i++) {
    const segGeo = buildCobbleRibbonGeometry(PATH_CURVES[i], 0.58, isMobile ? 28 : 42);
    const segMesh = new THREE.Mesh(segGeo, cobbleMat);
    segMesh.receiveShadow = true;
    segMesh.name = `cobble-path-${i}`;
    group.add(segMesh);
  }

  // 3. Frozen Mirror Pond
  const pondBedGeo = new THREE.CircleGeometry(1, isMobile ? 40 : 64);
  pondBedGeo.rotateX(-Math.PI / 2);
  pondBedGeo.scale(POND_RX * 1.05, 1, POND_RZ * 1.05);
  const pondBedMat = new THREE.MeshStandardMaterial({
    color: 0x0b223a,
    roughness: 0.95,
    metalness: 0.05,
  });
  const pondBed = new THREE.Mesh(pondBedGeo, pondBedMat);
  pondBed.position.set(POND_CENTER.x, -0.18, POND_CENTER.z);
  group.add(pondBed);

  const iceGeo = new THREE.CircleGeometry(1, isMobile ? 48 : 72);
  iceGeo.rotateX(-Math.PI / 2);
  iceGeo.scale(POND_RX * 1.08, 1, POND_RZ * 1.08);
  const iceMat = new THREE.MeshPhysicalMaterial({
    map: textures.iceMap,
    bumpMap: textures.iceBump,
    bumpScale: 0.032,
    color: 0xdff2ff,
    roughness: 0.12,
    metalness: 0.16,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    reflectivity: 0.9,
    transparent: true,
    opacity: 0.90,
    emissive: new THREE.Color(0x1f4f73),
    emissiveIntensity: 0.24,
  });
  const iceMesh = new THREE.Mesh(iceGeo, iceMat);
  iceMesh.position.set(POND_CENTER.x, ICE_LEVEL, POND_CENTER.z);
  iceMesh.receiveShadow = true;
  iceMesh.name = 'frozen-pond-ice';
  group.add(iceMesh);

  // Subtle snowy bank rim cushions & outer island snow drifts
  const driftMat = new THREE.MeshStandardMaterial({
    map: textures.snowMap,
    bumpMap: textures.snowBump,
    bumpScale: 0.04,
    color: 0xe6f0fb,
    roughness: 0.82,
    metalness: 0.02,
  });
  group.add(buildPondDrifts(driftMat));

  // 4. Heirloom Dark-Walnut & Brushed-Brass Keepsake Pedestal + 2027 Plaque
  const { pedestal, plateMat } = buildPedestal(textures, isMobile ? 64 : 96);
  group.add(pedestal);

  // Subtle animation state
  function update(elapsed) {
    // Gentle moonlit shimmer across frozen pond
    const shimmer = 0.20 + Math.sin(elapsed * 0.85) * 0.045 + Math.sin(elapsed * 2.1) * 0.015;
    iceMat.emissiveIntensity = shimmer;
    iceMat.roughness = 0.105 + Math.sin(elapsed * 0.65) * 0.02;

    // Subtle warmth across engraved front 2027 brass plaque
    plateMat.emissiveIntensity = 0.56 + Math.sin(elapsed * 1.1 + 0.5) * 0.06;
  }

  return {
    group,
    iceMesh,
    update,
  };
}
