import * as THREE from 'three';

function createRng(seed = 202705) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/* ============================================================================
 * Procedural CanvasTextures (100% self-contained, strict circular alpha!)
 * ============================================================================ */

function createContactShadowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size * 0.48);
  g.addColorStop(0.0, 'rgba(14, 24, 48, 0.46)');
  g.addColorStop(0.5, 'rgba(18, 30, 58, 0.24)');
  g.addColorStop(1.0, 'rgba(18, 30, 58, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFurTexture(baseHex, stripeHex, bellyHex = null) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (stripeHex) {
    ctx.strokeStyle = stripeHex;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.42;
    for (let y = 10; y < size; y += 22) {
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y - 6, size * 0.7, y + 6, size, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (bellyHex) {
    const g = ctx.createRadialGradient(size * 0.5, size * 0.55, 6, size * 0.5, size * 0.55, size * 0.42);
    g.addColorStop(0, bellyHex);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createEmoteTexture(kind) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Soft circular halo behind emote so it pops warmly without any square border
  const haloColor =
    kind === 'heart'
      ? 'rgba(255, 130, 162, 0.48)'
      : kind === 'sparkle'
        ? 'rgba(170, 224, 255, 0.48)'
        : 'rgba(255, 222, 125, 0.5)';
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.44);
  halo.addColorStop(0, haloColor);
  halo.addColorStop(0.58, haloColor.replace(/[\d.]+\)$/, '0.16)'));
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);

  if (kind === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.bezierCurveTo(-38, 4, -40, -28, -18, -32);
    ctx.bezierCurveTo(-6, -34, 0, -22, 0, -16);
    ctx.bezierCurveTo(0, -22, 6, -34, 18, -32);
    ctx.bezierCurveTo(40, -28, 38, 4, 0, 26);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -32, 0, 28);
    g.addColorStop(0, '#ff8eb0');
    g.addColorStop(0.6, '#ff4d79');
    g.addColorStop(1, '#d92f5d');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 240, 245, 0.85)';
    ctx.stroke();

    // Cute white glossy glint
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.ellipse(-14, -14, 7, 4.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'star') {
    const drawStar = (outerR, innerR, pts) => {
      ctx.beginPath();
      for (let i = 0; i < pts * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / pts - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };
    drawStar(34, 15, 5);
    const g = ctx.createRadialGradient(-6, -8, 4, 0, 0, 34);
    g.addColorStop(0, '#fff9d6');
    g.addColorStop(0.55, '#ffd45e');
    g.addColorStop(1, '#f09b2c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(255, 250, 224, 0.9)';
    ctx.stroke();
  } else if (kind === 'exclaim') {
    // Bold golden rounded "!" wow bubble
    ctx.fillStyle = '#ffe58f';
    ctx.strokeStyle = '#d4821a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-11, -30);
    ctx.quadraticCurveTo(0, -37, 11, -30);
    ctx.lineTo(6.5, 8);
    ctx.quadraticCurveTo(0, 12, -6.5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 24, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Little flanking sparkle ticks
    ctx.strokeStyle = 'rgba(255, 248, 200, 0.92)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, -18);
    ctx.lineTo(-32, -24);
    ctx.moveTo(24, -18);
    ctx.lineTo(32, -24);
    ctx.stroke();
  } else {
    // 4-pointed pastel sparkle cluster
    const drawFourPoint = (ox, oy, r) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy - r);
      ctx.quadraticCurveTo(ox + r * 0.18, oy - r * 0.18, ox + r, oy);
      ctx.quadraticCurveTo(ox + r * 0.18, oy + r * 0.18, ox, oy + r);
      ctx.quadraticCurveTo(ox - r * 0.18, oy + r * 0.18, ox - r, oy);
      ctx.quadraticCurveTo(ox - r * 0.18, oy - r * 0.18, ox, oy - r);
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = '#fff5cc';
    drawFourPoint(-4, -4, 28);
    ctx.fillStyle = '#b9e8ff';
    drawFourPoint(22, 16, 13);
    ctx.fillStyle = '#ffd1e3';
    drawFourPoint(18, -22, 9);
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ============================================================================
 * Adorable Plump Stylized Chibi Kitty Builder
 * ============================================================================ */

function buildScarf(mainMat, accentMat) {
  const g = new THREE.Group();
  const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.036, 9, 18), mainMat);
  neckRing.rotation.x = Math.PI / 2 - 0.12;
  neckRing.castShadow = true;
  g.add(neckRing);

  // Cute stripe band around front
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.121, 0.012, 6, 16, Math.PI * 1.1), accentMat);
  stripe.rotation.x = Math.PI / 2 - 0.12;
  stripe.rotation.z = Math.PI * 0.95;
  g.add(stripe);

  // Fluttering scarf tail pivoting gently
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0.068, -0.01, 0.105);
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.13, 0.022), mainMat);
  t1.position.set(0.018, -0.06, 0.018);
  t1.rotation.set(-0.28, 0.2, 0.24);
  t1.castShadow = true;
  tailPivot.add(t1);
  const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.026, 0.024), accentMat);
  fringe.position.set(0.032, -0.118, 0.035);
  fringe.rotation.set(-0.28, 0.2, 0.24);
  tailPivot.add(fringe);

  const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.02), mainMat);
  t2.position.set(-0.022, -0.042, 0.022);
  t2.rotation.set(-0.22, -0.15, -0.18);
  tailPivot.add(t2);

  g.add(tailPivot);
  return { group: g, tailPivot };
}

function buildSantaHat(hatMat, trimMat, pomMat) {
  const g = new THREE.Group();

  // Fluffy white brim
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.036, 9, 18), trimMat);
  brim.rotation.x = Math.PI / 2;
  brim.castShadow = true;
  g.add(brim);

  // Bent cozy conical hat curving playfully backward-side
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.01, 0),
    new THREE.Vector3(0.018, 0.11, -0.015),
    new THREE.Vector3(0.06, 0.19, -0.065),
    new THREE.Vector3(0.11, 0.17, -0.145),
  ]);
  // Tapered cone segments along curve for a plump velvet Santa cap!
  const pts = 7;
  for (let i = 0; i < pts; i++) {
    const t = i / (pts - 1);
    const p = curve.getPoint(t);
    const r = lerp(0.125, 0.026, Math.pow(t, 0.85));
    const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), hatMat);
    seg.position.copy(p);
    seg.scale.set(1, 0.9, 1);
    seg.castShadow = true;
    g.add(seg);
  }

  // Fluffy pom-pom ball at tip
  const tip = curve.getPoint(1);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), pomMat);
  pom.position.copy(tip).add(new THREE.Vector3(0.01, -0.015, -0.015));
  pom.castShadow = true;
  g.add(pom);

  return g;
}

function buildPomBeanie(knitMat, cuffMat, pomMat) {
  const g = new THREE.Group();
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.032, 9, 18), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.castShadow = true;
  g.add(cuff);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), knitMat);
  dome.position.y = 0.005;
  dome.scale.set(1.0, 0.95, 1.0);
  dome.castShadow = true;
  g.add(dome);

  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), pomMat);
  pom.position.set(0, 0.145, -0.01);
  pom.castShadow = true;
  g.add(pom);
  return g;
}

function buildEarmuffs(bandMat, puffMat) {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.016, 7, 18, Math.PI * 0.92), bandMat);
  band.rotation.z = Math.PI * 0.04;
  band.position.y = 0.01;
  g.add(band);

  for (const sx of [-1, 1]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 9), puffMat);
    puff.scale.set(0.75, 1.0, 1.0);
    puff.position.set(sx * 0.178, -0.005, 0.01);
    puff.castShadow = true;
    g.add(puff);
  }
  return g;
}

function buildIceSkate(bladeMat, bootMat) {
  const g = new THREE.Group();
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.036, 8), bootMat);
  boot.position.y = 0.034;
  g.add(boot);

  const runner = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.125), bladeMat);
  runner.position.set(0, 0.009, 0.012);
  g.add(runner);

  // Tiny upturned toe curl
  const curl = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.006, 5, 8, Math.PI * 0.8), bladeMat);
  curl.rotation.y = Math.PI / 2;
  curl.rotation.z = -Math.PI * 0.55;
  curl.position.set(0, 0.018, 0.072);
  g.add(curl);

  return g;
}

function buildKitty(spec, shared) {
  const root = new THREE.Group();
  root.name = `kitty_${spec.id}`;

  // Grounded soft contact shadow disc sitting flush on snow/ice
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shared.shadowTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.58), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // Hopping / tilting figurine pivot
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const furMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: spec.furTex || null,
    roughness: 0.82,
    metalness: 0.02,
  });
  if (!spec.furTex) furMat.color.setHex(spec.baseColor);

  const bellyMat = new THREE.MeshStandardMaterial({
    color: spec.bellyColor,
    roughness: 0.86,
    metalness: 0.02,
  });
  const accentTipMat = new THREE.MeshStandardMaterial({
    color: spec.tipColor || spec.bellyColor,
    roughness: 0.82,
    metalness: 0.02,
  });
  const innerEarMat = new THREE.MeshStandardMaterial({
    color: spec.innerEarColor || 0xf4b6c2,
    roughness: 0.8,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: spec.eyeColor || 0x161922,
    roughness: 0.08,
    metalness: 0.15,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0xf28fa3, roughness: 0.45 });
  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xff8ea8,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  // Slightly elevated body Y when wearing silver skates so skate blades kiss y=0.0
  const footLift = spec.hasSkates ? 0.025 : 0.0;

  // 1. Plump ovoid torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), furMat);
  torso.scale.set(0.98, 1.05, 1.16);
  torso.position.set(0, 0.175 + footLift, -0.01);
  torso.rotation.x = 0.14;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Cream fluffy chest puff
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), bellyMat);
  chest.scale.set(1.0, 1.12, 0.78);
  chest.position.set(0, 0.175 + footLift, 0.105);
  bodyPivot.add(chest);

  // 2. Stubby articulated front legs/arms (pivot at shoulders so they lift in WOW!)
  const armPivots = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.092, 0.195 + footLift, 0.088);

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.1, 6, 10), furMat);
    arm.position.set(0, -0.082, 0.01);
    arm.rotation.x = -0.1;
    arm.castShadow = true;
    pivot.add(arm);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), bellyMat);
    paw.scale.set(1.0, 0.75, 1.18);
    paw.position.set(0, -0.16, 0.02);
    paw.castShadow = true;
    pivot.add(paw);

    if (spec.hasSkates) {
      const skate = buildIceSkate(shared.silverBladeMat, shared.skateBootMat);
      skate.position.set(0, -(0.195 + footLift), 0.022);
      pivot.add(skate);
    }

    bodyPivot.add(pivot);
    armPivots.push(pivot);
  }

  // 3. Stubby articulated back legs/paws
  const legPivots = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.096, 0.13 + footLift, -0.068);

    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), furMat);
    haunch.scale.set(0.88, 1.0, 1.08);
    haunch.position.set(0, -0.02, 0);
    haunch.castShadow = true;
    pivot.add(haunch);

    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), bellyMat);
    foot.scale.set(0.95, 0.72, 1.25);
    foot.position.set(0, -0.095, 0.026);
    foot.castShadow = true;
    pivot.add(foot);

    if (spec.hasSkates) {
      const skate = buildIceSkate(shared.silverBladeMat, shared.skateBootMat);
      skate.position.set(0, -(0.13 + footLift), 0.032);
      pivot.add(skate);
    }

    bodyPivot.add(pivot);
    legPivots.push(pivot);
  }

  // 4. Fluffy curling articulated tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.14 + footLift, -0.145);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.075, -0.08),
    new THREE.Vector3(0.02, 0.18, -0.135),
    new THREE.Vector3(0.045, 0.255, -0.095),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.034, 8, false), furMat);
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.041, 10, 8), accentTipMat);
  tailTip.position.copy(tailCurve.getPoint(1));
  tailTip.castShadow = true;
  tailPivot.add(tailTip);
  bodyPivot.add(tailPivot);

  // 5. Oversized adorable chibi head!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.345 + footLift, 0.055);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.168, 20, 18), furMat);
  head.scale.set(1.14, 0.96, 1.04);
  head.castShadow = true;
  head.receiveShadow = true;
  headPivot.add(head);

  // Twin plump cream muzzle cheeks
  for (const sx of [-1, 1]) {
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), bellyMat);
    muzzle.scale.set(1.08, 0.85, 0.82);
    muzzle.position.set(sx * 0.042, -0.036, 0.148);
    headPivot.add(muzzle);
  }

  // Soft triangular rounded ears with pink inner triangles
  for (const sx of [-1, 1]) {
    const earGroup = new THREE.Group();
    earGroup.position.set(sx * 0.125, 0.115, -0.005);
    earGroup.rotation.z = sx * -0.44;
    earGroup.rotation.x = 0.08;

    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.135, 10), accentTipMat);
    outer.scale.set(1.0, 1.0, 0.56);
    outer.position.y = 0.048;
    outer.castShadow = true;
    earGroup.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.09, 8), innerEarMat);
    inner.scale.set(1.0, 1.0, 0.38);
    inner.position.set(0, 0.04, 0.018);
    earGroup.add(inner);

    headPivot.add(earGroup);
  }

  // Big glossy expressive eyes + twin white sparkle catchlights
  for (const sx of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(sx * 0.068, 0.008, 0.155);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), eyeMat);
    eye.scale.set(0.95, 1.08, 0.65);
    eyeGroup.add(eye);

    const g1 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), glintMat);
    g1.position.set(-0.01, 0.012, 0.022);
    eyeGroup.add(g1);

    const g2 = new THREE.Mesh(new THREE.SphereGeometry(0.0058, 6, 5), glintMat);
    g2.position.set(0.01, -0.01, 0.022);
    eyeGroup.add(g2);

    headPivot.add(eyeGroup);

    // Soft rosy blush cheek dot
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.028, 12), blushMat);
    blush.position.set(sx * 0.112, -0.032, 0.134);
    blush.rotation.y = sx * 0.55;
    headPivot.add(blush);
  }

  // Tiny pink triangle nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.02, 3), noseMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.z = Math.PI;
  nose.scale.set(1.1, 0.6, 0.85);
  nose.position.set(0, -0.022, 0.175);
  headPivot.add(nose);

  // Delicate cute whiskers (2 per side)
  const wGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.075, 4);
  wGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const wy of [-0.028, -0.046]) {
      const w = new THREE.Mesh(wGeo, shared.whiskerMat);
      w.position.set(sx * 0.125, wy, 0.145);
      w.rotation.y = sx * -0.45;
      w.rotation.z = sx * (wy > -0.04 ? 0.1 : -0.08);
      headPivot.add(w);
    }
  }

  // 6. Unique Festive Accessory!
  let scarfTailPivot = null;
  if (spec.accessory === 'santa_red') {
    const hat = buildSantaHat(shared.redVelvetMat, shared.whiteFurMat, shared.whiteFurMat);
    hat.position.set(0.015, 0.12, -0.005);
    hat.rotation.set(-0.08, 0.15, -0.18);
    headPivot.add(hat);
  } else if (spec.accessory === 'beanie_blue_scarf') {
    const beanie = buildPomBeanie(shared.tealKnitMat, shared.whiteFurMat, shared.whiteFurMat);
    beanie.position.set(0, 0.112, -0.008);
    beanie.rotation.set(-0.06, 0, 0.08);
    headPivot.add(beanie);
    const scarf = buildScarf(shared.skyScarfMat, shared.whiteFurMat);
    scarf.group.position.set(0, 0.258 + footLift, 0.028);
    bodyPivot.add(scarf.group);
    scarfTailPivot = scarf.tailPivot;
  } else if (spec.accessory === 'crimson_scarf_bell') {
    const scarf = buildScarf(shared.redVelvetMat, shared.goldMat);
    scarf.group.position.set(0, 0.258 + footLift, 0.028);
    bodyPivot.add(scarf.group);
    scarfTailPivot = scarf.tailPivot;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), shared.goldMat);
    bell.position.set(0, 0.228 + footLift, 0.142);
    bodyPivot.add(bell);
  } else if (spec.accessory === 'santa_emerald') {
    const hat = buildSantaHat(shared.emeraldVelvetMat, shared.goldMat, shared.whiteFurMat);
    hat.position.set(-0.012, 0.12, -0.005);
    hat.rotation.set(-0.08, -0.2, 0.18);
    headPivot.add(hat);
  } else if (spec.accessory === 'earmuffs_bow') {
    const muffs = buildEarmuffs(shared.burgundyMat, shared.burgundyPuffMat);
    muffs.position.set(0, 0.028, 0.005);
    headPivot.add(muffs);
    // Cute burgundy velvet chest bow
    const bow = new THREE.Group();
    bow.position.set(0, 0.232 + footLift, 0.132);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 7, 6), shared.burgundyMat);
    bow.add(knot);
    for (const sx of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), shared.burgundyMat);
      loop.scale.set(1.2, 0.72, 0.6);
      loop.position.set(sx * 0.032, 0, 0);
      loop.rotation.z = sx * -0.25;
      bow.add(loop);
    }
    bodyPivot.add(bow);
  }

  // Slight scale tweak so kitties feel like charming individuals (height ~0.50–0.58)
  root.scale.setScalar(spec.scale || 1.0);

  // Pooled floating cute emote sprites for WOW mode (2 per kitty)
  const emoteSlots = [];
  const emoteKinds = ['heart', 'star', 'exclaim', 'sparkle'];
  for (let i = 0; i < 2; i++) {
    const kind = emoteKinds[(spec.index + i * 2) % emoteKinds.length];
    const sMat = new THREE.SpriteMaterial({
      map: shared.emoteTex[kind],
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(sMat);
    sprite.scale.set(0.001, 0.001, 1);
    sprite.visible = false;
    root.add(sprite);
    emoteSlots.push({
      sprite,
      mat: sMat,
      age: i * 0.62,
      life: 1.25 + i * 0.22,
      offsetX: (i === 0 ? -1 : 1) * 0.14,
      kind,
    });
  }

  return {
    root,
    bodyPivot,
    headPivot,
    armPivots,
    legPivots,
    tailPivot,
    scarfTailPivot,
    shadowDisc,
    shadowMat,
    emoteSlots,
  };
}

/* ============================================================================
 * Public Factory: createKitties(textures, getTerrainHeight, terrainConstants, options)
 * ============================================================================ */

export function createKitties(textures, getTerrainHeight, terrainConstants, options = {}) {
  const {
    POND_CENTER = { x: 1.8, z: 4.6 },
    POND_RX = 4.0,
    POND_RZ = 2.6,
    ICE_LEVEL = 0.08,
  } = terrainConstants || {};
  void textures;
  void options;

  const rng = createRng(20270515);
  const group = new THREE.Group();
  group.name = 'new_year_kitties';

  const shared = {
    shadowTex: createContactShadowTexture(),
    emoteTex: {
      heart: createEmoteTexture('heart'),
      star: createEmoteTexture('star'),
      exclaim: createEmoteTexture('exclaim'),
      sparkle: createEmoteTexture('sparkle'),
    },
    redVelvetMat: new THREE.MeshStandardMaterial({ color: 0xb92a32, roughness: 0.78 }),
    emeraldVelvetMat: new THREE.MeshStandardMaterial({ color: 0x1d6b47, roughness: 0.78 }),
    tealKnitMat: new THREE.MeshStandardMaterial({ color: 0x2d8a96, roughness: 0.85 }),
    skyScarfMat: new THREE.MeshStandardMaterial({ color: 0x62b2e8, roughness: 0.86 }),
    burgundyMat: new THREE.MeshStandardMaterial({ color: 0x7b2238, roughness: 0.76 }),
    burgundyPuffMat: new THREE.MeshStandardMaterial({ color: 0xa2334f, roughness: 0.9 }),
    whiteFurMat: new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.92 }),
    goldMat: new THREE.MeshStandardMaterial({ color: 0xe6be63, roughness: 0.3, metalness: 0.82 }),
    silverBladeMat: new THREE.MeshStandardMaterial({ color: 0xdbe6f2, roughness: 0.2, metalness: 0.9 }),
    skateBootMat: new THREE.MeshStandardMaterial({ color: 0x2b364a, roughness: 0.5 }),
    whiskerMat: new THREE.MeshBasicMaterial({ color: 0x3b3533 }),
  };

  // Precomputed closed smooth ground loops (strictly clear of houses, pond bank, gifts, lampposts!)
  const squareLoop = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(1.65, 0, 0.25),
      new THREE.Vector3(0.55, 0, 1.72),
      new THREE.Vector3(-0.82, 0, 1.92),
      new THREE.Vector3(-2.12, 0, 0.55),
      new THREE.Vector3(-2.72, 0, -0.58),
      new THREE.Vector3(-1.72, 0, -2.02),
      new THREE.Vector3(0.68, 0, -2.12),
      new THREE.Vector3(1.86, 0, -0.82),
    ],
    true,
    'catmullrom',
    0.55
  );

  const sleighLoop = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-2.85, 0, 3.05),
      new THREE.Vector3(-2.68, 0, 4.48),
      new THREE.Vector3(-3.28, 0, 5.72),
      new THREE.Vector3(-4.52, 0, 3.82),
      new THREE.Vector3(-4.38, 0, 2.75),
      new THREE.Vector3(-3.38, 0, 2.38),
    ],
    true,
    'catmullrom',
    0.55
  );

  const rightBankLoop = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(2.05, 0, 0.92),
      new THREE.Vector3(3.38, 0, 1.25),
      new THREE.Vector3(4.72, 0, 2.22),
      new THREE.Vector3(6.28, 0, 3.68),
      new THREE.Vector3(6.22, 0, 5.45),
    ],
    false,
    'catmullrom',
    0.5
  );

  const specs = [
    {
      index: 0,
      id: 'ginger',
      name: 'Рыжик',
      furTex: createFurTexture('#e88b3a', '#bd5b1c', '#fff0d8'),
      baseColor: 0xe88b3a,
      bellyColor: 0xfff2de,
      tipColor: 0xe88b3a,
      innerEarColor: 0xf6b2bc,
      accessory: 'santa_red',
      hasSkates: true,
      isSkater: true,
      scale: 1.04,
      skateType: 'figure8',
      speed: 0.58,
      phase: 0.0,
    },
    {
      index: 1,
      id: 'snowy',
      name: 'Снежок',
      furTex: createFurTexture('#f5f7fc', '#dde4f0', '#ffffff'),
      baseColor: 0xf5f7fc,
      bellyColor: 0xffffff,
      tipColor: 0xedf2fa,
      innerEarColor: 0xf7b9c8,
      accessory: 'beanie_blue_scarf',
      hasSkates: true,
      isSkater: true,
      scale: 0.98,
      skateType: 'ellipse',
      speed: -0.52,
      phase: 2.35,
    },
    {
      index: 2,
      id: 'caramel',
      name: 'Булочка',
      furTex: createFurTexture('#eccba2', '#c89b6e', '#fff7eb'),
      baseColor: 0xeccba2,
      bellyColor: 0xfff6ea,
      tipColor: 0x704930, // chocolate ear & tail tips!
      innerEarColor: 0xf0adb8,
      accessory: 'crimson_scarf_bell',
      hasSkates: false,
      isSkater: false,
      scale: 1.0,
      curve: squareLoop,
      curveT: 0.08,
      speed: 0.088,
      phase: 0.9,
    },
    {
      index: 3,
      id: 'charcoal',
      name: 'Уголёк',
      furTex: null,
      baseColor: 0x3b4252,
      bellyColor: 0xeef3fa,
      tipColor: 0x2f3542,
      innerEarColor: 0x8f7a88,
      eyeColor: 0x28c77a, // bright emerald eyes!
      accessory: 'santa_emerald',
      hasSkates: false,
      isSkater: false,
      scale: 1.02,
      curve: sleighLoop,
      curveT: 0.25,
      speed: 0.098,
      phase: 1.8,
    },
    {
      index: 4,
      id: 'peach',
      name: 'Корица',
      furTex: createFurTexture('#ebb597', '#cf8d6f', '#fff3ea'),
      baseColor: 0xebb597,
      bellyColor: 0xfff4eb,
      tipColor: 0xcf8d6f,
      innerEarColor: 0xf5b3be,
      accessory: 'earmuffs_bow',
      hasSkates: false,
      isSkater: false,
      scale: 0.96,
      curve: rightBankLoop,
      pingPong: true,
      curveT: 1.45,
      speed: 0.42,
      phase: 3.1,
    },
  ];

  const kitties = specs.map((spec) => {
    const rig = buildKitty(spec, shared);
    group.add(rig.root);
    return {
      spec,
      rig,
      mode: spec.isSkater ? 'skate' : 'play',
      x: 0,
      y: 0,
      z: 0,
      facing: 0,
      targetPos: new THREE.Vector3(),
      lookTarget: new THREE.Vector3(),
      wowPhase: rng() * Math.PI * 2,
      curveT: spec.curveT || 0,
      skateT: spec.phase || 0,
      hopTimer: 0,
    };
  });

  // Helper: pond normalized ellipse distance (1.0 == shoreline)
  function pondNormDist(x, z) {
    const dx = (x - POND_CENTER.x) / POND_RX;
    const dz = (z - POND_CENTER.z) / POND_RZ;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function surfaceYAt(x, z, isSkater = false) {
    const th = getTerrainHeight(x, z);
    const nd = pondNormDist(x, z);
    if (isSkater && nd < 1.02) {
      return ICE_LEVEL + 0.004;
    }
    if (nd < 1.0) {
      return Math.max(th, ICE_LEVEL + 0.004);
    }
    return th;
  }

  function sampleHomePose(k, outPos, outNextPos) {
    const s = k.spec;
    if (s.isSkater) {
      const sampleSkate = (tt, target) => {
        if (s.skateType === 'figure8') {
          target.x = POND_CENTER.x + Math.sin(tt) * POND_RX * 0.46;
          target.z = POND_CENTER.z + Math.sin(tt * 2) * POND_RZ * 0.36;
        } else {
          target.x = POND_CENTER.x + Math.cos(tt) * POND_RX * 0.42;
          target.z = POND_CENTER.z + Math.sin(tt) * POND_RZ * 0.42;
        }
        target.y = ICE_LEVEL + 0.004;
      };
      sampleSkate(k.skateT, outPos);
      sampleSkate(k.skateT + (s.speed >= 0 ? 0.06 : -0.06), outNextPos);
    } else if (s.pingPong) {
      const u = 0.5 - 0.5 * Math.cos(k.curveT);
      const uNext = 0.5 - 0.5 * Math.cos(k.curveT + 0.08);
      const p0 = s.curve.getPointAt(clamp(u, 0.001, 0.999));
      const p1 = s.curve.getPointAt(clamp(uNext, 0.001, 0.999));
      outPos.set(p0.x, surfaceYAt(p0.x, p0.z, false), p0.z);
      outNextPos.set(p1.x, surfaceYAt(p1.x, p1.z, false), p1.z);
    } else {
      const p0 = s.curve.getPointAt(k.curveT % 1);
      const p1 = s.curve.getPointAt((k.curveT + 0.02) % 1);
      outPos.set(p0.x, surfaceYAt(p0.x, p0.z, false), p0.z);
      outNextPos.set(p1.x, surfaceYAt(p1.x, p1.z, false), p1.z);
    }
  }

  // Initialize exact starting positions on frame 0
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  for (const k of kitties) {
    sampleHomePose(k, tmpA, tmpB);
    k.x = tmpA.x;
    k.y = tmpA.y;
    k.z = tmpA.z;
    k.facing = Math.atan2(tmpB.x - tmpA.x, tmpB.z - tmpA.z);
    k.rig.root.position.set(k.x, k.y, k.z);
    k.rig.root.rotation.y = k.facing;
  }

  // Gather state management
  let releaseTimer = -1; // >= 0 counts down linger before returning home
  const activeGiftCenter = new THREE.Vector3();

  // Front/side arc angles (0 = +Z toward hero camera). Leaves an open viewing gap
  // right in front of the gift so the box & ribbon stay unobstructed on desktop & mobile!
  const GATHER_ANGLES = [-1.62, -1.04, -0.44, 0.28, 0.96];
  const GATHER_RADII = [1.38, 1.32, 1.24, 1.26, 1.36];

  function computeGatherSpots(worldPos) {
    const gx = worldPos.x;
    const gz = worldPos.z;
    const spots = [];
    for (let i = 0; i < kitties.length; i++) {
      const angle = GATHER_ANGLES[i];
      let r = GATHER_RADII[i];
      let sx = gx + Math.sin(angle) * r;
      let sz = gz + Math.cos(angle) * r;

      // Avoid placing a kitty on top of the village signpost/front edge if near pond
      if (pondNormDist(sx, sz) < 1.05 && sz > 2.2) {
        r = Math.max(0.95, r - 0.14);
        sx = gx + Math.sin(angle) * r;
        sz = gz + Math.cos(angle) * r;
      }

      // Softly nudge away from hero tree trunk (-0.8, -0.4) if needed
      const tdx = sx - -0.8;
      const tdz = sz - -0.4;
      const td = Math.hypot(tdx, tdz);
      if (td < 1.05 && td > 0.001) {
        sx = -0.8 + (tdx / td) * 1.05;
        sz = -0.4 + (tdz / td) * 1.05;
      }

      const sy = surfaceYAt(sx, sz, kitties[i].spec.isSkater);
      spots.push(new THREE.Vector3(sx, sy, sz));
    }
    return spots;
  }

  function hideEmotes(k) {
    for (const slot of k.rig.emoteSlots) {
      slot.sprite.visible = false;
      slot.mat.opacity = 0;
    }
  }

  function gatherAt(worldPos) {
    if (!worldPos) return;
    releaseTimer = -1;
    activeGiftCenter.copy(worldPos);
    const spots = computeGatherSpots(worldPos);
    for (let i = 0; i < kitties.length; i++) {
      const k = kitties[i];
      k.targetPos.copy(spots[i]);
      k.lookTarget.set(worldPos.x, worldPos.y + 0.18, worldPos.z);
      k.mode = 'run_to_gift';
    }
  }

  function forceGatherAt(worldPos) {
    if (!worldPos) return;
    releaseTimer = -1;
    activeGiftCenter.copy(worldPos);
    const spots = computeGatherSpots(worldPos);
    for (let i = 0; i < kitties.length; i++) {
      const k = kitties[i];
      k.targetPos.copy(spots[i]);
      k.lookTarget.set(worldPos.x, worldPos.y + 0.18, worldPos.z);
      k.x = spots[i].x;
      k.y = spots[i].y;
      k.z = spots[i].z;
      k.facing = Math.atan2(worldPos.x - k.x, worldPos.z - k.z);
      k.mode = 'wow';
      k.rig.root.position.set(k.x, k.y, k.z);
      k.rig.root.rotation.y = k.facing;
      // Pre-seed emote ages so sparkles/hearts are immediately visible on snapshot!
      k.rig.emoteSlots.forEach((slot, idx) => {
        slot.age = 0.25 + idx * 0.45;
        slot.sprite.visible = true;
      });
    }
  }

  function returnHomeAll() {
    for (const k of kitties) {
      k.mode = 'return';
      hideEmotes(k);
    }
  }

  function releaseGather(opts = {}) {
    const immediate = opts === true || Boolean(opts && opts.immediate);
    if (immediate) {
      releaseTimer = -1;
      returnHomeAll();
    } else if (releaseTimer < 0) {
      // Cozy ~1.8s admire linger before happily trotting back to skating/playing
      releaseTimer = 1.8;
    }
  }

  function getStates() {
    return kitties.map((k) => ({
      name: k.spec.name,
      mode: k.mode === 'return' ? (k.spec.isSkater ? 'skate' : 'play') : k.mode,
      x: Number(k.x.toFixed(3)),
      y: Number(k.y.toFixed(3)),
      z: Number(k.z.toFixed(3)),
    }));
  }

  function updateEmotes(k, dt, elapsed) {
    const { emoteSlots } = k.rig;
    const isWow = k.mode === 'wow';
    for (let i = 0; i < emoteSlots.length; i++) {
      const slot = emoteSlots[i];
      if (!isWow) {
        slot.sprite.visible = false;
        slot.mat.opacity = 0;
        continue;
      }
      slot.age += dt;
      if (slot.age >= slot.life) {
        slot.age -= slot.life;
      }
      const t = slot.age / slot.life;
      slot.sprite.visible = true;

      // Pop-in ease, gentle float upward, smooth fade out at top
      const pop = t < 0.2 ? t / 0.2 : 1.0;
      const bounce = t < 0.22 ? 1.0 + Math.sin((t / 0.22) * Math.PI) * 0.28 : 1.0;
      const fade = t > 0.7 ? (1.0 - t) / 0.3 : 1.0;
      const sc = 0.34 * pop * bounce;

      slot.sprite.scale.set(sc, sc, 1);
      slot.sprite.position.set(
        slot.offsetX + Math.sin(elapsed * 3.8 + i * 2.1 + k.wowPhase) * 0.055,
        0.72 + t * 0.44,
        0.06
      );
      slot.mat.opacity = clamp(fade * pop * 0.96, 0, 1);
    }
  }

  function update(elapsed, dt) {
    const stepDt = Math.min(Math.max(dt || 0.016, 0.001), 0.05);

    if (releaseTimer >= 0) {
      releaseTimer -= stepDt;
      if (releaseTimer <= 0) {
        releaseTimer = -1;
        returnHomeAll();
      }
    }

    // Subtle mutual dodge between the 2 pond skaters so they weave playfully
    const skater0 = kitties[0];
    const skater1 = kitties[1];

    for (let i = 0; i < kitties.length; i++) {
      const k = kitties[i];
      const { spec, rig } = k;
      let hopY = 0;
      let bodyTiltX = 0;
      let bodyTiltZ = 0;
      let headTiltZ = 0;
      let headTiltX = 0;
      let armAngleL = 0;
      let armAngleR = 0;
      let legAngleL = 0;
      let legAngleR = 0;
      let tailWagSpeed = 2.6;
      let tailWagAmp = 0.22;

      if (k.mode === 'skate') {
        k.skateT += spec.speed * stepDt;
        sampleHomePose(k, tmpA, tmpB);

        // Gentle separation if the two skaters cross paths on ice
        if (i === 1) {
          const ddx = tmpA.x - skater0.x;
          const ddz = tmpA.z - skater0.z;
          const dist = Math.hypot(ddx, ddz);
          if (dist < 0.78 && dist > 0.01) {
            const push = (0.78 - dist) * 0.65;
            tmpA.x += (ddx / dist) * push;
            tmpA.z += (ddz / dist) * push;
          }
        }

        const followRate = 1 - Math.exp(-stepDt * 8.5);
        k.x = lerp(k.x, tmpA.x, followRate);
        k.z = lerp(k.z, tmpA.z, followRate);
        k.y = ICE_LEVEL + 0.004;

        const targetFacing = Math.atan2(tmpB.x - tmpA.x, tmpB.z - tmpA.z);
        k.facing = lerpAngle(k.facing, targetFacing, 1 - Math.exp(-stepDt * 7.5));

        // Graceful gliding lean & alternating push stroke!
        const glide = Math.sin(elapsed * 3.1 + spec.phase);
        bodyTiltZ = glide * 0.14;
        bodyTiltX = 0.1;
        hopY = Math.abs(glide) * 0.018;
        armAngleL = -0.35 + glide * 0.25;
        armAngleR = -0.35 - glide * 0.25;
        legAngleL = glide * 0.38;
        legAngleR = -glide * 0.38;
        headTiltZ = -glide * 0.08;
        tailWagSpeed = 3.2;
        tailWagAmp = 0.3;
      } else if (k.mode === 'play') {
        if (spec.pingPong) {
          k.curveT += spec.speed * stepDt;
        } else {
          k.curveT = (k.curveT + spec.speed * stepDt) % 1;
        }
        sampleHomePose(k, tmpA, tmpB);

        // Safety clamp: keep ground kitties strictly off the frozen pond!
        if (pondNormDist(tmpA.x, tmpA.z) < 1.04) {
          const dx = tmpA.x - POND_CENTER.x;
          const dz = tmpA.z - POND_CENTER.z;
          const d = Math.hypot(dx / POND_RX, dz / POND_RZ) || 1;
          tmpA.x = POND_CENTER.x + (dx / d) * 1.06;
          tmpA.z = POND_CENTER.z + (dz / d) * 1.06;
          tmpA.y = surfaceYAt(tmpA.x, tmpA.z, false);
        }

        const followRate = 1 - Math.exp(-stepDt * 8.5);
        k.x = lerp(k.x, tmpA.x, followRate);
        k.z = lerp(k.z, tmpA.z, followRate);
        k.y = surfaceYAt(k.x, k.z, false);

        const targetFacing = Math.atan2(tmpB.x - tmpA.x, tmpB.z - tmpA.z);
        k.facing = lerpAngle(k.facing, targetFacing, 1 - Math.exp(-stepDt * 8.0));

        // Joyful bouncy trotting hops!
        const trot = elapsed * 7.8 + spec.phase;
        hopY = Math.max(0, Math.sin(trot)) * 0.085;
        bodyTiltX = 0.14 + Math.sin(trot) * 0.06;
        armAngleL = Math.sin(trot) * 0.45 - 0.12;
        armAngleR = -Math.sin(trot) * 0.45 - 0.12;
        legAngleL = -Math.sin(trot) * 0.42;
        legAngleR = Math.sin(trot) * 0.42;
        headTiltZ = Math.sin(elapsed * 3.4 + spec.phase) * 0.09;
        tailWagSpeed = 5.4;
        tailWagAmp = 0.34;
      } else if (k.mode === 'run_to_gift') {
        const dx = k.targetPos.x - k.x;
        const dz = k.targetPos.z - k.z;
        const dist = Math.hypot(dx, dz);
        const runSpeed = 4.2;

        if (dist < 0.14) {
          k.x = k.targetPos.x;
          k.z = k.targetPos.z;
          k.y = surfaceYAt(k.x, k.z, spec.isSkater);
          k.mode = 'wow';
          // Pop emotes right away on arrival!
          rig.emoteSlots.forEach((slot, idx) => {
            slot.age = idx * 0.42;
            slot.sprite.visible = true;
          });
        } else {
          const move = Math.min(dist, runSpeed * stepDt);
          k.x += (dx / dist) * move;
          k.z += (dz / dist) * move;
          k.y = surfaceYAt(k.x, k.z, spec.isSkater);

          const targetFacing = Math.atan2(dx, dz);
          k.facing = lerpAngle(k.facing, targetFacing, 1 - Math.exp(-stepDt * 12.0));
        }

        // Eager scurrying hops toward the opened gift!
        const gallop = elapsed * 13.5 + k.wowPhase;
        hopY = Math.max(0, Math.sin(gallop)) * 0.14;
        bodyTiltX = 0.24;
        armAngleL = Math.sin(gallop) * 0.65 - 0.35;
        armAngleR = -Math.sin(gallop) * 0.65 - 0.35;
        legAngleL = -Math.sin(gallop) * 0.58;
        legAngleR = Math.sin(gallop) * 0.58;
        headTiltX = -0.14;
        tailWagSpeed = 9.5;
        tailWagAmp = 0.45;
      } else if (k.mode === 'wow') {
        // Turn affectionately toward the opened gift box!
        const targetFacing = Math.atan2(k.lookTarget.x - k.x, k.lookTarget.z - k.z);
        k.facing = lerpAngle(k.facing, targetFacing, 1 - Math.exp(-stepDt * 10.0));
        k.y = surfaceYAt(k.x, k.z, spec.isSkater);

        // Excited joyful WOW jumping, raised waving paws, curious head tilt, rapid tail wag!
        const bounce = elapsed * 6.8 + k.wowPhase;
        hopY = Math.abs(Math.sin(bounce)) * 0.175;
        bodyTiltX = -0.06 + Math.sin(bounce) * 0.08;
        bodyTiltZ = Math.sin(bounce * 0.5) * 0.09;
        headTiltZ = Math.sin(elapsed * 3.1 + k.wowPhase) * 0.22;
        headTiltX = -0.16;

        // Wave both paws HIGH up excitedly!
        const wave = Math.sin(elapsed * 12.0 + k.wowPhase) * 0.34;
        armAngleL = -2.25 + wave;
        armAngleR = -2.25 - wave;
        legAngleL = hopY > 0.06 ? 0.22 : 0.0;
        legAngleR = hopY > 0.06 ? -0.18 : 0.0;
        tailWagSpeed = 13.5;
        tailWagAmp = 0.58;
      } else if (k.mode === 'return') {
        sampleHomePose(k, tmpA, tmpB);
        const dx = tmpA.x - k.x;
        const dz = tmpA.z - k.z;
        const dist = Math.hypot(dx, dz);
        const retSpeed = 3.2;

        if (dist < 0.18) {
          k.x = tmpA.x;
          k.z = tmpA.z;
          k.y = tmpA.y;
          k.mode = spec.isSkater ? 'skate' : 'play';
        } else {
          const move = Math.min(dist, retSpeed * stepDt);
          k.x += (dx / dist) * move;
          k.z += (dz / dist) * move;
          k.y = surfaceYAt(k.x, k.z, spec.isSkater);

          const targetFacing = Math.atan2(dx, dz);
          k.facing = lerpAngle(k.facing, targetFacing, 1 - Math.exp(-stepDt * 10.0));
        }

        const trot = elapsed * 9.5 + spec.phase;
        hopY = Math.max(0, Math.sin(trot)) * 0.095;
        bodyTiltX = 0.16;
        armAngleL = Math.sin(trot) * 0.45 - 0.12;
        armAngleR = -Math.sin(trot) * 0.45 - 0.12;
        legAngleL = -Math.sin(trot) * 0.4;
        legAngleR = Math.sin(trot) * 0.4;
        tailWagSpeed = 6.0;
        tailWagAmp = 0.34;
      }

      // Apply transforms to rig
      rig.root.position.set(k.x, k.y, k.z);
      rig.root.rotation.y = k.facing;

      rig.bodyPivot.position.y = hopY;
      rig.bodyPivot.rotation.set(bodyTiltX, 0, bodyTiltZ);

      rig.headPivot.rotation.set(headTiltX, 0, headTiltZ);
      rig.armPivots[0].rotation.x = armAngleL;
      rig.armPivots[1].rotation.x = armAngleR;
      rig.legPivots[0].rotation.x = legAngleL;
      rig.legPivots[1].rotation.x = legAngleR;

      rig.tailPivot.rotation.z = Math.sin(elapsed * tailWagSpeed + k.wowPhase) * tailWagAmp;
      rig.tailPivot.rotation.x = k.mode === 'wow' ? 0.25 : 0.0;

      if (rig.scarfTailPivot) {
        rig.scarfTailPivot.rotation.x = Math.sin(elapsed * 5.2 + k.wowPhase) * 0.18 + (k.mode === 'run_to_gift' ? 0.32 : 0.0);
      }

      // Subtle grounded contact shadow shrinks slightly while hopping
      const shadowScale = clamp(1.0 - hopY * 1.45, 0.65, 1.0);
      rig.shadowDisc.scale.set(shadowScale, shadowScale, 1);
      rig.shadowMat.opacity = clamp(0.92 - hopY * 2.1, 0.45, 0.92);

      // Update floating heart/star/! emotes
      updateEmotes(k, stepDt, elapsed);
    }
  }

  return {
    group,
    gatherAt,
    releaseGather,
    forceGatherAt,
    getStates,
    update,
  };
}
