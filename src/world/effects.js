import * as THREE from 'three';

function createFallbackSoftSprite() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 250, 240, 0.72)');
  grad.addColorStop(0.62, 'rgba(210, 230, 255, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyDome(moonDir) {
  const geometry = new THREE.SphereGeometry(120, 48, 32);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uMoonDir: { value: moonDir.clone().normalize() },
      uZenithColor: { value: new THREE.Color('#030611') },
      uMidColor: { value: new THREE.Color('#091836') },
      uHorizonColor: { value: new THREE.Color('#122342') },
      uDuskBlushColor: { value: new THREE.Color('#281c42') },
      uBelowColor: { value: new THREE.Color('#040814') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uMoonDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uDuskBlushColor;
      uniform vec3 uBelowColor;

      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;

        // Smooth multi-stop Arctic twilight vertical gradient
        float up = clamp(h, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.36, up));
        col = mix(col, uZenithColor, smoothstep(0.24, 0.92, up));

        // Frosty teal-blue glow near back horizon to silhouette village & aurora
        float northGlow = smoothstep(0.2, -0.85, dir.z) * exp(-abs(h - 0.06) * 5.2);
        col += vec3(0.05, 0.14, 0.22) * northGlow;

        // Subtle warm magenta-violet dusk blush band near low horizon (continuous across ±Z)
        float horizonBand = exp(-pow((h - 0.04) * 5.6, 2.0));
        float blushSide = 0.5 + 0.5 * (dir.x * 0.72 + dir.z * 0.28);
        col = mix(col, uDuskBlushColor, horizonBand * (0.22 + 0.30 * blushSide));

        // Soft warm-silver atmospheric scatter around the winter moon
        float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
        col += vec3(0.32, 0.42, 0.65) * pow(moonDot, 14.0) * 0.42;
        col += vec3(0.55, 0.62, 0.78) * pow(moonDot, 64.0) * 0.35;

        // Seamless deep midnight floor beneath horizon (preserves horizon glow continuously)
        col = mix(col, uBelowColor, smoothstep(0.02, -0.48, h));

        // Subtle anti-banding dither
        float dither = (hash(gl_FragCoord.xy) - 0.5) * 0.008;
        col += dither;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky-dome';
  mesh.renderOrder = -10;
  return { mesh, material };
}

function createMoon(moonPos, glowTex) {
  const moonGroup = new THREE.Group();
  moonGroup.name = 'winter-moon';
  moonGroup.position.copy(moonPos);

  const moonGeo = new THREE.SphereGeometry(2.75, 40, 32);
  const moonMat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vObjPos;
      void main() {
        vObjPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vObjPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.06;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float mare = fbm(vObjPos * 2.8 + vec3(1.4, -0.8, 0.6));
        float craters = fbm(vObjPos * 7.2);
        float shade = smoothstep(0.32, 0.78, mare) * 0.16 + craters * 0.06;

        vec3 brightColor = vec3(1.0, 0.985, 0.93);
        vec3 silverColor = vec3(0.80, 0.85, 0.95);
        vec3 col = mix(brightColor, silverColor, shade);

        // Soft warm-silver limb luminosity
        float ndotv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limb = pow(1.0 - ndotv, 2.2);
        col = mix(col, vec3(0.95, 0.97, 1.0), limb * 0.45);
        col *= 1.08 + 0.03 * sin(uTime * 0.4);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.renderOrder = -6;
  moonGroup.add(moonMesh);

  // Layered translucent atmospheric halos
  const haloSpecs = [
    { scale: 11.5, color: '#fff8e8', opacity: 0.36 },
    { scale: 21.0, color: '#b7d4ff', opacity: 0.22 },
    { scale: 36.0, color: '#6b98df', opacity: 0.11 },
  ];
  const halos = haloSpecs.map((spec) => {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: spec.color,
      transparent: true,
      opacity: spec.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(spec.scale);
    sprite.renderOrder = -7;
    moonGroup.add(sprite);
    return { sprite, baseOpacity: spec.opacity, baseScale: spec.scale };
  });

  return {
    group: moonGroup,
    update(elapsed) {
      moonMat.uniforms.uTime.value = elapsed;
      const breathe = 1.0 + Math.sin(elapsed * 0.55) * 0.04;
      halos[0].sprite.material.opacity = halos[0].baseOpacity * (0.96 + 0.06 * Math.sin(elapsed * 0.8));
      halos[1].sprite.scale.setScalar(halos[1].baseScale * breathe);
      halos[2].sprite.scale.setScalar(halos[2].baseScale * (1.0 + Math.sin(elapsed * 0.32 + 1.0) * 0.05));
    },
  };
}

function createAuroraRibbon(curvePoints, height, seed, opacity, speed) {
  const curve = new THREE.CatmullRomCurve3(curvePoints);
  const segsU = 96;
  const segsV = 18;
  const positions = new Float32Array((segsU + 1) * (segsV + 1) * 3);
  const uvs = new Float32Array((segsU + 1) * (segsV + 1) * 2);
  const indices = [];

  for (let i = 0; i <= segsU; i++) {
    const u = i / segsU;
    const p = curve.getPoint(u);
    // Gentle curtain arch rising taller near center
    const hScale = 0.72 + 0.42 * Math.sin(u * Math.PI);
    for (let j = 0; j <= segsV; j++) {
      const v = j / segsV;
      const idx = i * (segsV + 1) + j;
      positions[idx * 3 + 0] = p.x;
      positions[idx * 3 + 1] = p.y + v * height * hScale;
      positions[idx * 3 + 2] = p.z + Math.sin(u * Math.PI * 3.0 + seed) * 1.4 * v;
      uvs[idx * 2 + 0] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let i = 0; i < segsU; i++) {
    for (let j = 0; j < segsV; j++) {
      const a = i * (segsV + 1) + j;
      const b = (i + 1) * (segsV + 1) + j;
      const c = (i + 1) * (segsV + 1) + (j + 1);
      const d = i * (segsV + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uEmerald: { value: new THREE.Color('#38f0b8') },
      uCyan: { value: new THREE.Color('#48c9ff') },
      uViolet: { value: new THREE.Color('#9b6bff') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform float uSpeed;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float waveA = sin(uv.x * 9.0 + uTime * 0.28 * uSpeed + uSeed) * 2.2;
        float waveB = cos(uv.x * 16.5 - uTime * 0.19 * uSpeed + uSeed * 2.1) * 1.1;
        pos.z += (waveA + waveB) * (0.35 + uv.y * 0.95);
        pos.x += sin(uv.x * 5.0 + uTime * 0.14 * uSpeed + uSeed) * 0.9 * uv.y;
        pos.y += sin(uv.x * 7.0 + uTime * 0.16 * uSpeed + uSeed) * 0.65;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform float uOpacity;
      uniform float uSpeed;
      uniform vec3 uEmerald;
      uniform vec3 uCyan;
      uniform vec3 uViolet;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(13.7, 7.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float t = uTime * 0.22 * uSpeed;
        float u = vUv.x;
        float v = vUv.y;

        // Vertical silk curtain rays
        float ray1 = fbm(vec2(u * 14.0 + t * 0.45 + uSeed, v * 1.4 - t * 0.12));
        float ray2 = fbm(vec2(u * 29.0 - t * 0.35 + uSeed * 1.7, v * 1.9 + t * 0.08));
        float streaks = pow(clamp(ray1 * 0.65 + ray2 * 0.55, 0.0, 1.0), 1.45);
        float shimmer = 0.65 + 0.35 * sin(u * 42.0 + t * 2.2 + ray1 * 6.0);

        // Soft feathered edges on ends, sharp-ish bright lower skirt, wispy top fade
        float edgeX = smoothstep(0.0, 0.20, u) * smoothstep(1.0, 0.80, u);
        float lowerEdge = smoothstep(0.0, 0.16, v);
        float upperFade = pow(1.0 - smoothstep(0.18, 1.0, v), 1.65);

        // Hypnotic breathing envelope
        float breathe = 0.80 + 0.20 * sin(uTime * 0.35 + uSeed * 2.3 + u * 2.4);

        // Color gradient: emerald bottom -> icy cyan mid -> faint violet-rose rim
        vec3 col = mix(uEmerald, uCyan, smoothstep(0.08, 0.52, v + (ray2 - 0.5) * 0.18));
        col = mix(col, uViolet, smoothstep(0.46, 0.92, v + (ray1 - 0.5) * 0.14));

        // Extra crisp emerald inner core near lower curtain edge
        float skirtGlow = exp(-pow((v - 0.17) * 5.2, 2.0));
        col += uEmerald * skirtGlow * 0.38;

        float alpha = edgeX * lowerEdge * upperFade * (0.28 + 0.92 * streaks * shimmer) * breathe * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -5;
  return { mesh, material };
}

function createAurora() {
  const auroraGroup = new THREE.Group();
  auroraGroup.name = 'aurora-borealis';

  const ribbons = [
    createAuroraRibbon(
      [
        new THREE.Vector3(-42, 7.5, -38),
        new THREE.Vector3(-18, 10.5, -42),
        new THREE.Vector3(4, 9.2, -40),
        new THREE.Vector3(26, 11.2, -36),
        new THREE.Vector3(46, 8.8, -32),
      ],
      13.5,
      1.2,
      0.72,
      1.0
    ),
    createAuroraRibbon(
      [
        new THREE.Vector3(-48, 10.5, -43),
        new THREE.Vector3(-20, 14.0, -46),
        new THREE.Vector3(8, 11.8, -44),
        new THREE.Vector3(34, 14.5, -40),
      ],
      12.0,
      4.7,
      0.52,
      0.78
    ),
    createAuroraRibbon(
      [
        new THREE.Vector3(-34, 7.8, -34),
        new THREE.Vector3(-10, 9.8, -37),
        new THREE.Vector3(14, 11.0, -36),
        new THREE.Vector3(38, 8.6, -31),
      ],
      11.0,
      8.3,
      0.40,
      1.25
    ),
  ];

  ribbons.forEach((r) => auroraGroup.add(r.mesh));

  return {
    group: auroraGroup,
    update(elapsed) {
      for (let i = 0; i < ribbons.length; i++) {
        ribbons[i].material.uniforms.uTime.value = elapsed;
      }
    },
  };
}

function createStarfield(count) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  const palette = [
    new THREE.Color('#f4f8ff'),
    new THREE.Color('#cfe2ff'),
    new THREE.Color('#fff2d6'),
    new THREE.Color('#e2f3ff'),
    new THREE.Color('#f6e1ff'),
  ];

  for (let i = 0; i < count; i++) {
    const r = 90 + Math.random() * 22;
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    // Concentrate gracefully across upper hemisphere down slightly past horizon
    const cosPhi = -0.14 + Math.pow(v, 0.78) * 1.14;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));

    positions[i * 3 + 0] = r * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = r * cosPhi;
    positions[i * 3 + 2] = r * sinPhi * Math.sin(theta);

    const tint = palette[Math.floor(Math.random() * palette.length)];
    const brightness = 0.72 + Math.random() * 0.28;
    colors[i * 3 + 0] = tint.r * brightness;
    colors[i * 3 + 1] = tint.g * brightness;
    colors[i * 3 + 2] = tint.b * brightness;

    const isHero = Math.random() < 0.08;
    sizes[i] = isHero ? 4.4 + Math.random() * 2.8 : 1.5 + Math.random() * 2.4;
    phases[i] = Math.random() * Math.PI * 2;
    speeds[i] = 0.9 + Math.random() * 2.3;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vHorizonFade;
      varying float vIsHero;

      void main() {
        vColor = aColor;
        float tw = sin(uTime * aSpeed + aPhase);
        float tw2 = sin(uTime * aSpeed * 1.7 + aPhase * 2.3);
        vTwinkle = 0.48 + 0.36 * tw + 0.16 * tw2;
        vHorizonFade = smoothstep(-8.0, 14.0, position.y);
        vIsHero = step(4.2, aSize);

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (0.85 + 0.25 * tw) * uPixelRatio * (180.0 / max(-mvPosition.z, 40.0));
        gl_PointSize = clamp(gl_PointSize, 1.2, 16.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vHorizonFade;
      varying float vIsHero;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float edgeMask = smoothstep(0.5, 0.08, d);
        float core = exp(-d * d * 28.0);
        float halo = exp(-d * d * 9.0) * 0.42;

        // Subtle 4-point cross sparkle on bright hero stars
        float crossX = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 6.0);
        float crossY = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 6.0);
        float sparkle = (crossX + crossY) * 0.38 * vIsHero;

        float alpha = (core + halo + sparkle) * edgeMask * vTwinkle * vHorizonFade;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'starfield';
  points.renderOrder = -8;
  points.frustumCulled = false;

  return {
    points,
    update(elapsed) {
      material.uniforms.uTime.value = elapsed;
    },
  };
}

function createSnowLayer(count, config, spriteTex) {
  const { radius, minY, maxY, baseSize, maxPointSize = 18.0, speedMin, speedMax, swayAmp, opacity, isBokeh } = config;
  const height = maxY - minY;

  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4); // speed, phase, swayFreq, visibilityThreshold
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * radius;
    positions[i * 3 + 0] = Math.cos(angle) * rad;
    positions[i * 3 + 1] = minY + Math.random() * height;
    positions[i * 3 + 2] = Math.sin(angle) * rad;

    seeds[i * 4 + 0] = speedMin + Math.random() * (speedMax - speedMin);
    seeds[i * 4 + 1] = Math.random() * Math.PI * 2;
    seeds[i * 4 + 2] = 0.45 + Math.random() * 1.15;
    seeds[i * 4 + 3] = Math.random();

    sizes[i] = baseSize * (0.62 + Math.random() * 0.85);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: isBokeh ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uMap: { value: spriteTex },
      uTime: { value: 0 },
      uFallDist: { value: 0 },
      uWindDist: { value: 0 },
      uHeight: { value: height },
      uMinY: { value: minY },
      uRadius: { value: radius },
      uSwayAmp: { value: swayAmp },
      uOpacity: { value: opacity },
      uDensity: { value: 0.72 },
      uIsBokeh: { value: isBokeh ? 1.0 : 0.0 },
      uMaxPointSize: { value: maxPointSize },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uFallDist;
      uniform float uWindDist;
      uniform float uHeight;
      uniform float uMinY;
      uniform float uRadius;
      uniform float uSwayAmp;
      uniform float uDensity;
      uniform float uMaxPointSize;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vAngle;

      void main() {
        float spd = aSeed.x;
        float phase = aSeed.y;
        float freq = aSeed.z;
        float vis = aSeed.w;

        vec3 pos = position;

        // Smooth GPU vertical wrap
        float relY = mod(pos.y - uMinY - uFallDist * spd, uHeight);
        pos.y = uMinY + relY;

        // Silky wind drift + sinusoidal sway wrap inside cylinder bounds
        float driftX = uWindDist * (0.45 + 0.55 * spd) + sin(uTime * freq + phase) * uSwayAmp;
        float driftZ = uWindDist * 0.25 * (0.4 + 0.6 * spd) + cos(uTime * freq * 0.78 + phase * 1.4) * uSwayAmp * 0.85;
        float span = uRadius * 2.0;
        pos.x = mod(pos.x + driftX + uRadius, span) - uRadius;
        pos.z = mod(pos.z + driftZ + uRadius, span) - uRadius;

        float topFade = smoothstep(uHeight, uHeight - 2.6, relY);
        float bottomFade = smoothstep(0.0, 2.0, relY);
        float densityFade = smoothstep(uDensity + 0.06, uDensity - 0.10, vis);
        vAlpha = topFade * bottomFade * densityFade;
        vAngle = phase + uTime * (0.4 + 0.5 * freq);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(-mvPosition.z, 2.2);
        gl_PointSize = aSize * uPixelRatio * (240.0 / dist);
        gl_PointSize = clamp(gl_PointSize, 1.4, uMaxPointSize);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uIsBokeh;
      varying float vAlpha;
      varying float vAngle;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vAngle);
        float s = sin(vAngle);
        vec2 ruv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;

        float texAlpha = texture2D(uMap, ruv).a;
        vec3 texColor = texture2D(uMap, ruv).rgb;
        float d = length(uv);
        float softDisk = smoothstep(0.5, 0.06, d);

        float alpha = mix(texAlpha * softDisk, pow(softDisk, 1.65) * (0.55 + 0.45 * texAlpha), uIsBokeh);
        vec3 snowTint = mix(vec3(0.92, 0.96, 1.0), vec3(0.86, 0.93, 1.0), uIsBokeh);
        vec3 col = mix(snowTint, texColor * snowTint, 0.35);

        gl_FragColor = vec4(col, alpha * vAlpha * uOpacity);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = isBokeh ? 4 : 3;

  return { points, material };
}

function createMagicSparkles(count) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4); // speed, phase, radiusDrift, size

  const palette = [
    new THREE.Color('#ffd984'),
    new THREE.Color('#ffeab5'),
    new THREE.Color('#ffb866'),
    new THREE.Color('#fff5d6'),
  ];

  // Center focus around hero Christmas tree & square (-0.8, -0.4)
  const centerX = -0.8;
  const centerZ = -0.4;

  for (let i = 0; i < count; i++) {
    const tight = Math.random() < 0.58;
    const rad = tight ? Math.pow(Math.random(), 0.72) * 3.8 : 2.8 + Math.random() * 6.5;
    const angle = Math.random() * Math.PI * 2;
    positions[i * 3 + 0] = centerX + Math.cos(angle) * rad;
    positions[i * 3 + 1] = 0.5 + Math.random() * 6.6;
    positions[i * 3 + 2] = centerZ + Math.sin(angle) * rad;

    const c = palette[Math.floor(Math.random() * palette.length)];
    colors[i * 3 + 0] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    seeds[i * 4 + 0] = 0.25 + Math.random() * 0.45;
    seeds[i * 4 + 1] = Math.random() * Math.PI * 2;
    seeds[i * 4 + 2] = 0.22 + Math.random() * 0.52;
    seeds[i * 4 + 3] = 2.6 + Math.random() * 3.4;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float spd = aSeed.x;
        float phase = aSeed.y;
        float drift = aSeed.z;
        float sz = aSeed.w;

        vec3 pos = position;
        float relY = mod(pos.y - 0.5 + uTime * spd * 0.55, 6.8);
        pos.y = 0.5 + relY;
        pos.x += sin(uTime * spd * 1.4 + phase) * drift;
        pos.z += cos(uTime * spd * 1.1 + phase * 1.7) * drift;

        float lifeFade = smoothstep(0.0, 1.0, relY) * smoothstep(6.8, 5.1, relY);
        float pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (2.2 + spd * 3.0) + phase * 3.1), 1.8);
        vColor = aColor;
        vAlpha = lifeFade * pulse;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = sz * (0.75 + 0.55 * pulse) * uPixelRatio * (190.0 / max(-mvPosition.z, 2.5));
        gl_PointSize = clamp(gl_PointSize, 1.5, 20.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float edgeMask = smoothstep(0.5, 0.08, d);
        float core = exp(-d * d * 28.0);
        float halo = exp(-d * d * 9.0) * 0.45;
        float a = (core + halo) * edgeMask * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'golden-magic-sparkles';
  points.frustumCulled = false;
  points.renderOrder = 3;

  return {
    points,
    update(elapsed) {
      material.uniforms.uTime.value = elapsed;
    },
  };
}

function createChimneySmoke(smokeTex, isMobile) {
  const group = new THREE.Group();
  group.name = 'chimney-smoke';

  const poolSize = isMobile ? 54 : 90;
  const puffs = [];
  let chimneys = [];
  let spawnCursor = 0;

  for (let i = 0; i < poolSize; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex,
      color: new THREE.Color('#dbe8f8'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    sprite.renderOrder = 2;
    group.add(sprite);

    puffs.push({
      sprite,
      mat,
      active: false,
      age: 0,
      life: 1,
      vel: new THREE.Vector3(),
      startScale: 0.25,
      endScale: 1.5,
      rotSpeed: 0,
      phase: Math.random() * Math.PI * 2,
      baseOpacity: 0.34,
    });
  }

  function spawnPuff(origin, warmHint = 0) {
    const puff = puffs[spawnCursor];
    spawnCursor = (spawnCursor + 1) % poolSize;

    puff.active = true;
    puff.age = 0;
    puff.life = 3.2 + Math.random() * 2.0;
    puff.startScale = 0.24 + Math.random() * 0.1;
    puff.endScale = 1.45 + Math.random() * 0.55;
    puff.rotSpeed = (Math.random() - 0.5) * 0.7;
    puff.phase = Math.random() * Math.PI * 2;
    puff.baseOpacity = 0.38 + Math.random() * 0.12;
    puff.vel.set(
      0.26 + Math.random() * 0.18,
      0.56 + Math.random() * 0.26,
      -0.16 + (Math.random() - 0.5) * 0.16
    );

    puff.sprite.position.copy(origin);
    puff.sprite.position.x += (Math.random() - 0.5) * 0.08;
    puff.sprite.position.z += (Math.random() - 0.5) * 0.08;
    puff.sprite.scale.setScalar(puff.startScale);
    puff.mat.rotation = Math.random() * Math.PI * 2;
    // Slight warm hearth tint when freshly emitted
    puff.mat.color.set('#dce8f8').lerp(new THREE.Color('#ffecd2'), warmHint * 0.35);
    puff.mat.opacity = 0;
    puff.sprite.visible = true;
  }

  return {
    group,
    setChimneys(list) {
      if (!Array.isArray(list)) {
        chimneys = [];
        return;
      }
      chimneys = list
        .filter((item) => item && item.position)
        .map((item) => ({
          position: item.position.clone(),
          rate: item.rate ?? 2.2,
          acc: Math.random() * 0.5,
        }));

      // Seed a few delicate rising puffs right away so chimneys feel alive immediately
      for (const ch of chimneys) {
        for (let k = 0; k < 3; k++) {
          spawnPuff(ch.position, 0.5);
          const p = puffs[(spawnCursor - 1 + poolSize) % poolSize];
          p.age = p.life * (0.18 + k * 0.26);
          p.sprite.position.addScaledVector(p.vel, p.age * 0.85);
        }
      }
    },
    update(elapsed, dt) {
      for (let i = 0; i < chimneys.length; i++) {
        const ch = chimneys[i];
        ch.acc += dt * ch.rate;
        while (ch.acc >= 1.0) {
          ch.acc -= 1.0;
          spawnPuff(ch.position, 1.0);
        }
      }

      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        if (!p.active) continue;

        p.age += dt;
        const u = p.age / p.life;
        if (u >= 1.0) {
          p.active = false;
          p.sprite.visible = false;
          continue;
        }

        const curlX = Math.sin(elapsed * 1.15 + p.phase + u * 4.2) * 0.22;
        const curlZ = Math.cos(elapsed * 0.92 + p.phase * 1.3 + u * 3.6) * 0.16;
        p.sprite.position.x += (p.vel.x + curlX) * dt;
        p.sprite.position.y += p.vel.y * (1.0 - u * 0.22) * dt;
        p.sprite.position.z += (p.vel.z + curlZ) * dt;

        const scale = THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(u, 0.72));
        p.sprite.scale.setScalar(scale);
        p.mat.rotation += p.rotSpeed * dt;

        // Soft cool-off from subtle warm tint to pale Arctic bluish-white
        if (u < 0.35) {
          p.mat.color.set('#dce8f8').lerp(new THREE.Color('#ffe8c8'), (1 - u / 0.35) * 0.28);
        } else {
          p.mat.color.set('#d5e4f6');
        }

        const fadeIn = Math.min(u / 0.18, 1.0);
        const fadeOut = Math.pow(1.0 - u, 1.45);
        p.mat.opacity = p.baseOpacity * fadeIn * fadeOut;
      }
    },
  };
}

function createFireworksSystem(glowTex, isMobile) {
  const group = new THREE.Group();
  group.name = 'festive-fireworks';

  const palettes = [
    [new THREE.Color('#ffcf56'), new THREE.Color('#fff1b8')], // vivid champagne gold
    [new THREE.Color('#ff4264'), new THREE.Color('#ffd08a')], // rich ruby & warm gold
    [new THREE.Color('#30f5b5'), new THREE.Color('#d2fff2')], // bright emerald mint
    [new THREE.Color('#4dbdff'), new THREE.Color('#e0f5ff')], // crisp sapphire-ice
    [new THREE.Color('#ff8cb4'), new THREE.Color('#ffe09e')], // luminous rose gold
  ];

  const maxRockets = isMobile ? 6 : 10;
  const sparksPerBurst = isMobile ? 76 : 112;
  const trailPerRocket = 12;
  const totalParticles = maxRockets * (sparksPerBurst + trailPerRocket);

  const positions = new Float32Array(totalParticles * 3);
  const colors = new Float32Array(totalParticles * 3);
  const sizes = new Float32Array(totalParticles);
  const alphas = new Float32Array(totalParticles);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (240.0 / max(-mvPosition.z, 6.0));
        gl_PointSize = clamp(gl_PointSize, 0.0, 28.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float edgeMask = smoothstep(0.5, 0.08, d);
        float core = exp(-d * d * 28.0);
        float halo = exp(-d * d * 9.0) * 0.52;
        float a = (core + halo) * edgeMask * vAlpha;
        gl_FragColor = vec4(vColor * 1.25, clamp(a * 1.15, 0.0, 1.0));
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  group.add(points);

  // Flash sprites for glowing burst ignition halo
  const flashes = [];
  for (let i = 0; i < maxRockets; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ffe5ad',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    sprite.renderOrder = 5;
    group.add(sprite);
    flashes.push({ sprite, mat });
  }

  // Slot states
  const slots = [];
  for (let i = 0; i < maxRockets; i++) {
    const burstSparks = [];
    for (let s = 0; s < sparksPerBurst; s++) {
      burstSparks.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color(),
        size: 1,
        life: 1,
        twinklePhase: 0,
      });
    }
    const trail = [];
    for (let t = 0; t < trailPerRocket; t++) {
      trail.push(new THREE.Vector3());
    }
    slots.push({
      mode: 'idle', // 'idle' | 'rising' | 'burst'
      age: 0,
      ascentDuration: 0.72,
      burstDuration: 2.35,
      startPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      currentPos: new THREE.Vector3(),
      palette: palettes[0],
      trail,
      trailHead: 0,
      sparks: burstSparks,
      isWillow: false,
      flashAge: 0,
      flashActive: false,
      delayTimer: 0,
    });
  }

  let autoTimer = 5.5 + Math.random() * 4.5;
  let slotCursor = 0;

  function acquireSlot() {
    for (let i = 0; i < maxRockets; i++) {
      const idx = (slotCursor + i) % maxRockets;
      if (slots[idx].mode === 'idle') {
        slotCursor = (idx + 1) % maxRockets;
        return { slot: slots[idx], index: idx };
      }
    }
    const idx = slotCursor;
    slotCursor = (slotCursor + 1) % maxRockets;
    return { slot: slots[idx], index: idx };
  }

  function pickSkyPosition() {
    const x = -11.0 + Math.random() * 22.0;
    const y = 7.5 + Math.random() * 6.0;
    const z = -16.0 - Math.random() * 9.0;
    return new THREE.Vector3(x, y, z);
  }

  function igniteBurst(slot, index, pos, palette) {
    slot.mode = 'burst';
    slot.age = 0;
    slot.palette = palette || palettes[Math.floor(Math.random() * palettes.length)];
    slot.isWillow = Math.random() < 0.34;
    slot.burstDuration = slot.isWillow ? 2.75 + Math.random() * 0.45 : 1.95 + Math.random() * 0.45;
    slot.targetPos.copy(pos);

    const flash = flashes[index];
    flash.sprite.position.copy(pos);
    flash.sprite.scale.setScalar(slot.isWillow ? 7.8 : 6.4);
    flash.mat.color.copy(slot.palette[0]);
    flash.mat.opacity = 0.85;
    flash.sprite.visible = true;
    slot.flashAge = 0;
    slot.flashActive = true;

    const baseSpeed = slot.isWillow ? 4.4 + Math.random() * 1.4 : 5.4 + Math.random() * 1.9;
    const dualRing = Math.random() < 0.45;

    for (let s = 0; s < sparksPerBurst; s++) {
      const sp = slot.sparks[s];
      sp.pos.copy(pos);
      sp.twinklePhase = Math.random() * Math.PI * 2;
      sp.life = 0.72 + Math.random() * 0.28;

      // Fibonacci-ish jittered spherical distribution for lush chrysanthemum shell
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const radXY = Math.sqrt(Math.max(0, 1 - u * u));
      let vx = radXY * Math.cos(theta);
      let vy = u;
      let vz = radXY * Math.sin(theta);

      let shellSpeed = baseSpeed * (0.86 + Math.random() * 0.28);
      if (dualRing && s < sparksPerBurst * 0.38) {
        shellSpeed *= 0.56;
        sp.color.copy(slot.palette[1]);
        sp.size = 2.4 + Math.random() * 1.5;
      } else {
        sp.color.copy(slot.palette[0]).lerp(slot.palette[1], Math.random() * 0.38);
        sp.size = slot.isWillow ? 2.6 + Math.random() * 1.4 : 3.0 + Math.random() * 1.8;
      }

      if (slot.isWillow) {
        vy *= 0.88;
        vy += 0.18;
      }

      sp.vel.set(vx * shellSpeed, vy * shellSpeed, vz * shellSpeed);
    }
  }

  function launchRocket(targetPos, palette, delay = 0) {
    const { slot, index } = acquireSlot();
    const target = targetPos ? targetPos.clone() : pickSkyPosition();
    slot.palette = palette || palettes[Math.floor(Math.random() * palettes.length)];
    slot.targetPos.copy(target);
    slot.startPos.set(target.x + (Math.random() - 0.5) * 4.0, -0.5, target.z - 1.5);
    slot.currentPos.copy(slot.startPos);
    slot.ascentDuration = 0.62 + Math.random() * 0.32;
    slot.age = 0;
    slot.delayTimer = delay;
    slot.mode = 'rising';
    for (let t = 0; t < trailPerRocket; t++) {
      slot.trail[t].copy(slot.startPos);
    }
    slot.trailHead = 0;
    flashes[index].sprite.visible = false;
    slot.flashActive = false;
  }

  function launchImmediate(targetPos) {
    const { slot, index } = acquireSlot();
    const target = targetPos ? targetPos.clone() : pickSkyPosition();
    const palette = palettes[Math.floor(Math.random() * palettes.length)];
    // Fill short vertical streak in trail so the instant burst still looks freshly launched
    for (let t = 0; t < trailPerRocket; t++) {
      slot.trail[t].set(target.x, target.y - t * 0.42, target.z);
    }
    igniteBurst(slot, index, target, palette);
  }

  function launchSalvo(count = 3) {
    const n = Math.max(1, Math.min(count, maxRockets));
    const usedPalettes = [...palettes].sort(() => Math.random() - 0.5);
    launchImmediate(pickSkyPosition());
    for (let i = 1; i < n; i++) {
      const p = pickSkyPosition();
      p.x = (i - (n - 1) * 0.5) * 7.2 + (Math.random() - 0.5) * 2.8;
      p.y = 8.0 + Math.random() * 5.2;
      launchRocket(p, usedPalettes[i % usedPalettes.length], i * 0.28);
    }
  }

  return {
    group,
    launchFirework: launchImmediate,
    launchSalvo,
    update(elapsed, dt) {
      // Tasteful periodic distant salvo every ~9–14s
      autoTimer -= dt;
      if (autoTimer <= 0) {
        autoTimer = 9.0 + Math.random() * 5.0;
        const n = Math.random() < 0.42 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          launchRocket(pickSkyPosition(), palettes[Math.floor(Math.random() * palettes.length)], i * 0.42);
        }
      }

      const drag = Math.pow(0.24, dt);
      const gravity = 2.65;

      for (let i = 0; i < maxRockets; i++) {
        const slot = slots[i];
        const baseIdx = i * (sparksPerBurst + trailPerRocket);
        const flash = flashes[i];

        // Update ignition halo flash
        if (slot.flashActive) {
          slot.flashAge += dt;
          const fu = slot.flashAge / 0.48;
          if (fu >= 1.0) {
            slot.flashActive = false;
            flash.sprite.visible = false;
          } else {
            flash.mat.opacity = 0.78 * Math.pow(1.0 - fu, 2.2);
            flash.sprite.scale.setScalar((slot.isWillow ? 7.8 : 6.4) * (0.85 + fu * 0.9));
          }
        }

        if (slot.mode === 'idle') {
          for (let k = 0; k < sparksPerBurst + trailPerRocket; k++) {
            alphas[baseIdx + k] = 0;
          }
          continue;
        }

        if (slot.mode === 'rising') {
          if (slot.delayTimer > 0) {
            slot.delayTimer -= dt;
            for (let k = 0; k < sparksPerBurst + trailPerRocket; k++) {
              alphas[baseIdx + k] = 0;
            }
            continue;
          }

          slot.age += dt;
          const u = Math.min(slot.age / slot.ascentDuration, 1.0);
          const ease = 1.0 - Math.pow(1.0 - u, 2.2);

          slot.currentPos.lerpVectors(slot.startPos, slot.targetPos, ease);
          slot.currentPos.x += Math.sin(u * Math.PI) * 0.45;

          slot.trailHead = (slot.trailHead + 1) % trailPerRocket;
          slot.trail[slot.trailHead].copy(slot.currentPos);

          // Render rising comet tail
          for (let t = 0; t < trailPerRocket; t++) {
            const trIdx = (slot.trailHead - t + trailPerRocket) % trailPerRocket;
            const pIdx = baseIdx + t;
            positions[pIdx * 3 + 0] = slot.trail[trIdx].x;
            positions[pIdx * 3 + 1] = slot.trail[trIdx].y;
            positions[pIdx * 3 + 2] = slot.trail[trIdx].z;
            colors[pIdx * 3 + 0] = 1.0;
            colors[pIdx * 3 + 1] = 0.9;
            colors[pIdx * 3 + 2] = 0.65;
            sizes[pIdx] = (1.0 - t / trailPerRocket) * 3.8 + 0.8;
            alphas[pIdx] = Math.pow(1.0 - t / trailPerRocket, 1.45) * 0.95;
          }
          for (let s = 0; s < sparksPerBurst; s++) {
            alphas[baseIdx + trailPerRocket + s] = 0;
          }

          if (u >= 1.0) {
            igniteBurst(slot, i, slot.targetPos, slot.palette);
          }
          continue;
        }

        // Burst mode
        slot.age += dt;
        const bu = slot.age / slot.burstDuration;
        if (bu >= 1.0) {
          slot.mode = 'idle';
          for (let k = 0; k < sparksPerBurst + trailPerRocket; k++) {
            alphas[baseIdx + k] = 0;
          }
          continue;
        }

        // Fade out residual launch trail swiftly
        const trailFade = Math.max(0, 1.0 - bu * 4.5);
        for (let t = 0; t < trailPerRocket; t++) {
          const pIdx = baseIdx + t;
          positions[pIdx * 3 + 0] = slot.trail[t].x;
          positions[pIdx * 3 + 1] = slot.trail[t].y;
          positions[pIdx * 3 + 2] = slot.trail[t].z;
          colors[pIdx * 3 + 0] = slot.palette[0].r;
          colors[pIdx * 3 + 1] = slot.palette[0].g;
          colors[pIdx * 3 + 2] = slot.palette[0].b;
          sizes[pIdx] = 2.0 * (1.0 - t / trailPerRocket);
          alphas[pIdx] = trailFade * (1.0 - t / trailPerRocket) * 0.55;
        }

        const localDrag = slot.isWillow ? Math.pow(0.18, dt) : drag;
        const localGrav = slot.isWillow ? 3.25 : gravity;

        for (let s = 0; s < sparksPerBurst; s++) {
          const sp = slot.sparks[s];
          sp.vel.multiplyScalar(localDrag);
          sp.vel.y -= localGrav * dt;
          sp.pos.addScaledVector(sp.vel, dt);

          const pIdx = baseIdx + trailPerRocket + s;
          const su = Math.min(bu / sp.life, 1.0);
          const twinkle =
            su > 0.45 ? 0.58 + 0.42 * Math.sin(elapsed * 26.0 + sp.twinklePhase) : 1.0;

          positions[pIdx * 3 + 0] = sp.pos.x;
          positions[pIdx * 3 + 1] = sp.pos.y;
          positions[pIdx * 3 + 2] = sp.pos.z;
          colors[pIdx * 3 + 0] = sp.color.r;
          colors[pIdx * 3 + 1] = sp.color.g;
          colors[pIdx * 3 + 2] = sp.color.b;
          sizes[pIdx] = sp.size * (1.0 - su * 0.35);
          alphas[pIdx] = Math.pow(1.0 - su, slot.isWillow ? 1.35 : 1.75) * twinkle;
        }
      }

      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aColor.needsUpdate = true;
      geometry.attributes.aSize.needsUpdate = true;
      geometry.attributes.aAlpha.needsUpdate = true;
    },
  };
}

function createGiftBurstSystem(glowTex, isMobile) {
  const group = new THREE.Group();
  group.name = 'gift-burst-sparkles';

  const maxBursts = 4;
  const sparksPerBurst = isMobile ? 48 : 60;
  const totalParticles = maxBursts * sparksPerBurst;

  const positions = new Float32Array(totalParticles * 3);
  const colors = new Float32Array(totalParticles * 3);
  const sizes = new Float32Array(totalParticles);
  const alphas = new Float32Array(totalParticles);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (210.0 / max(-mvPosition.z, 2.5));
        gl_PointSize = clamp(gl_PointSize, 0.0, 22.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float edgeMask = smoothstep(0.5, 0.08, d);
        float core = exp(-d * d * 28.0);
        float halo = exp(-d * d * 9.0) * 0.48;
        float a = (core + halo) * edgeMask * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  group.add(points);

  const flashes = [];
  const slots = [];
  const goldColor = new THREE.Color('#f6d38a');
  const ivoryColor = new THREE.Color('#fff5db');
  const scratchAccent = new THREE.Color();
  const scratchMix = new THREE.Color();

  for (let i = 0; i < maxBursts; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ffe5ad',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    sprite.renderOrder = 6;
    group.add(sprite);
    flashes.push({ sprite, mat });

    const sparks = [];
    for (let s = 0; s < sparksPerBurst; s++) {
      sparks.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color(),
        size: 2.0,
        life: 1.0,
        twinklePhase: 0,
      });
    }
    slots.push({
      active: false,
      age: 0,
      duration: 1.45,
      flashAge: 0,
      flashActive: false,
      sparks,
    });
  }

  let cursor = 0;
  let needsClearUpload = false;

  function spawnGiftBurst(worldPos, accentColor = '#f6d38a') {
    if (!worldPos) return;
    const idx = cursor;
    cursor = (cursor + 1) % maxBursts;
    const slot = slots[idx];
    const flash = flashes[idx];

    const ox = worldPos.x ?? 0;
    const oy = (worldPos.y ?? 0.6) + 0.12;
    const oz = worldPos.z ?? 0;

    try {
      scratchAccent.set(accentColor || '#f6d38a');
    } catch {
      scratchAccent.copy(goldColor);
    }

    slot.active = true;
    slot.age = 0;
    slot.duration = 1.35 + Math.random() * 0.25;
    slot.flashAge = 0;
    slot.flashActive = true;

    flash.sprite.position.set(ox, oy + 0.15, oz);
    flash.sprite.scale.setScalar(2.6);
    flash.mat.color.copy(goldColor).lerp(scratchAccent, 0.35);
    flash.mat.opacity = 0.82;
    flash.sprite.visible = true;

    for (let s = 0; s < sparksPerBurst; s++) {
      const sp = slot.sparks[s];
      sp.pos.set(
        ox + (Math.random() - 0.5) * 0.18,
        oy + Math.random() * 0.12,
        oz + (Math.random() - 0.5) * 0.18
      );
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.85 + Math.random() * 1.95;
      const upSpeed = 2.55 + Math.random() * 2.85;
      sp.vel.set(Math.cos(angle) * spread, upSpeed, Math.sin(angle) * spread);

      sp.life = 0.68 + Math.random() * 0.32;
      sp.twinklePhase = Math.random() * Math.PI * 2;
      sp.size = 1.9 + Math.random() * 2.1;

      const r = Math.random();
      if (r < 0.45) {
        scratchMix.copy(goldColor).lerp(ivoryColor, Math.random() * 0.45);
      } else if (r < 0.82) {
        scratchMix.copy(scratchAccent).lerp(goldColor, Math.random() * 0.35);
      } else {
        scratchMix.copy(ivoryColor);
      }
      sp.color.copy(scratchMix);
    }

    needsClearUpload = true;
  }

  return {
    group,
    spawnGiftBurst,
    update(elapsed, dt) {
      let anyActive = false;
      const drag = Math.pow(0.28, dt);
      const gravity = 4.6;

      for (let i = 0; i < maxBursts; i++) {
        const slot = slots[i];
        const flash = flashes[i];
        const baseIdx = i * sparksPerBurst;

        if (slot.flashActive) {
          slot.flashAge += dt;
          const fu = slot.flashAge / 0.38;
          if (fu >= 1.0) {
            slot.flashActive = false;
            flash.sprite.visible = false;
          } else {
            flash.mat.opacity = 0.78 * Math.pow(1.0 - fu, 2.1);
            flash.sprite.scale.setScalar(2.6 * (0.85 + fu * 0.85));
          }
        }

        if (!slot.active) {
          if (needsClearUpload) {
            for (let s = 0; s < sparksPerBurst; s++) {
              alphas[baseIdx + s] = 0;
            }
          }
          continue;
        }

        anyActive = true;
        slot.age += dt;
        const u = slot.age / slot.duration;
        if (u >= 1.0) {
          slot.active = false;
          for (let s = 0; s < sparksPerBurst; s++) {
            alphas[baseIdx + s] = 0;
          }
          continue;
        }

        for (let s = 0; s < sparksPerBurst; s++) {
          const sp = slot.sparks[s];
          sp.vel.multiplyScalar(drag);
          sp.vel.y -= gravity * dt;
          sp.pos.addScaledVector(sp.vel, dt);

          const pIdx = baseIdx + s;
          const su = Math.min(u / sp.life, 1.0);
          const twinkle =
            su > 0.3 ? 0.55 + 0.45 * Math.sin(elapsed * 28.0 + sp.twinklePhase) : 1.0;

          positions[pIdx * 3 + 0] = sp.pos.x;
          positions[pIdx * 3 + 1] = sp.pos.y;
          positions[pIdx * 3 + 2] = sp.pos.z;
          colors[pIdx * 3 + 0] = sp.color.r;
          colors[pIdx * 3 + 1] = sp.color.g;
          colors[pIdx * 3 + 2] = sp.color.b;
          sizes[pIdx] = sp.size * (1.0 - su * 0.45);
          alphas[pIdx] = Math.pow(1.0 - su, 1.55) * twinkle;
        }
      }

      if (anyActive || needsClearUpload) {
        geometry.attributes.position.needsUpdate = true;
        geometry.attributes.aColor.needsUpdate = true;
        geometry.attributes.aSize.needsUpdate = true;
        geometry.attributes.aAlpha.needsUpdate = true;
        needsClearUpload = anyActive;
      }
    },
  };
}

function createCloudPuffTexture(variant = 0) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Offscreen draw layer so we can feather cleanly without hard borders
  const puffs =
    variant === 0
      ? [
          // Plump storybook cumulus
          { x: 0.50, y: 0.56, r: 0.28 },
          { x: 0.31, y: 0.59, r: 0.21 },
          { x: 0.69, y: 0.58, r: 0.22 },
          { x: 0.42, y: 0.41, r: 0.21 },
          { x: 0.59, y: 0.42, r: 0.20 },
          { x: 0.22, y: 0.65, r: 0.14 },
          { x: 0.79, y: 0.64, r: 0.15 },
        ]
      : variant === 1
      ? [
          // Sweeping asymmetrical flank billow
          { x: 0.46, y: 0.55, r: 0.27 },
          { x: 0.28, y: 0.60, r: 0.20 },
          { x: 0.66, y: 0.52, r: 0.24 },
          { x: 0.53, y: 0.39, r: 0.20 },
          { x: 0.76, y: 0.62, r: 0.16 },
          { x: 0.35, y: 0.46, r: 0.17 },
        ]
      : [
          // Soft translucent misty veil
          { x: 0.50, y: 0.52, r: 0.34 },
          { x: 0.32, y: 0.54, r: 0.25 },
          { x: 0.68, y: 0.54, r: 0.25 },
          { x: 0.50, y: 0.40, r: 0.22 },
        ];

  const isVeil = variant === 2;

  // 1. Rich twilight-indigo sculpted underside base
  for (const p of puffs) {
    const cx = p.x * size;
    const cy = (p.y + 0.055) * size;
    const rad = p.r * size;
    const g = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
    g.addColorStop(0.0, isVeil ? 'rgba(26, 46, 86, 0.84)' : 'rgba(16, 30, 62, 0.98)');
    g.addColorStop(0.60, isVeil ? 'rgba(22, 38, 74, 0.46)' : 'rgba(20, 36, 72, 0.78)');
    g.addColorStop(1.0, 'rgba(18, 32, 66, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Crisp frosty slate-blue mid body
  for (const p of puffs) {
    const cx = p.x * size;
    const cy = (p.y - 0.015) * size;
    const rad = p.r * size * 0.94;
    const g = ctx.createRadialGradient(cx, cy - rad * 0.18, rad * 0.06, cx, cy, rad);
    g.addColorStop(0.0, isVeil ? 'rgba(128, 162, 212, 0.74)' : 'rgba(92, 132, 188, 0.96)');
    g.addColorStop(0.56, isVeil ? 'rgba(94, 130, 182, 0.38)' : 'rgba(68, 102, 152, 0.70)');
    g.addColorStop(1.0, 'rgba(48, 74, 120, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Luminous pale moonlit-cream upper rim highlight for billow definition
  for (const p of puffs) {
    const cx = p.x * size;
    const cy = (p.y - 0.072) * size;
    const rad = p.r * size * 0.68;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0.0, isVeil ? 'rgba(232, 242, 255, 0.56)' : 'rgba(236, 244, 255, 0.90)');
    g.addColorStop(0.50, isVeil ? 'rgba(190, 214, 246, 0.24)' : 'rgba(186, 212, 248, 0.46)');
    g.addColorStop(1.0, 'rgba(160, 190, 232, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Soft feathered radial outer alpha mask (zero hard/square edges)
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(size / 2, size / 2, size * 0.16, size / 2, size / 2, size * 0.49);
  mask.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  mask.addColorStop(0.72, 'rgba(255, 255, 255, 0.88)');
  mask.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function createIntroClouds(isMobile) {
  const introCloudsGroup = new THREE.Group();
  introCloudsGroup.name = 'intro-clouds';
  introCloudsGroup.renderOrder = 8;

  const textures = [
    createCloudPuffTexture(0),
    createCloudPuffTexture(1),
    createCloudPuffTexture(2),
  ];

  // Compact parting cloud corridor between intro start (z≈49, y≈13.8) and landing (z≈26.8, y≈6.2).
  // Lean count: 20 sprites desktop, 12 sprites mobile.
  const desktopSpecs = [
    // Soft opening misty veil (clears swiftly between p = 0.0 and 0.46)
    { x: -3.2, y: 12.6, z: 42.5, sx: 24, sy: 15, px: -12, py: 4.5, pz: -3, op: 0.72, v: 2, role: 'veil', tint: '#d4e2fa' },
    { x:  1.2, y: 11.8, z: 40.5, sx: 22, sy: 14, px:  13, py: 3.5, pz: -3, op: 0.64, v: 2, role: 'veil', tint: '#c5d7f5' },

    // Near foreground billowing walls (part wide dramatically as camera emerges)
    { x: -12.5, y: 12.8, z: 44.5, sx: 24, sy: 15, px: -22, py: 2.0, pz: 4, op: 0.94, v: 0, role: 'wall', tint: '#d2e0fa' },
    { x:  10.8, y: 12.4, z: 43.8, sx: 25, sy: 16, px:  22, py: 2.2, pz: 4, op: 0.92, v: 1, role: 'wall', tint: '#cfe0fa' },
    { x:  -2.2, y: 19.6, z: 43.2, sx: 26, sy: 14, px:  -6, py: 15,  pz: 3, op: 0.90, v: 0, role: 'arch', tint: '#dce8ff' },
    { x:  -2.6, y:  5.8, z: 42.8, sx: 26, sy: 12, px:  -5, py: -11, pz: 3, op: 0.86, v: 1, role: 'floor', tint: '#9eb7db' },

    // Mid corridor parting curtains (z ≈ 33..39)
    { x: -11.8, y: 10.6, z: 38.2, sx: 23, sy: 14, px: -21, py: 1.5, pz: 2, op: 0.90, v: 1, role: 'wall', tint: '#cadbf7' },
    { x:  11.4, y: 10.2, z: 37.5, sx: 23, sy: 14, px:  21, py: 1.8, pz: 2, op: 0.88, v: 0, role: 'wall', tint: '#c9daf7' },
    { x:  -8.2, y: 16.5, z: 36.8, sx: 21, sy: 12, px: -14, py: 13,  pz: 2, op: 0.82, v: 0, role: 'arch', tint: '#dbe7ff' },
    { x:   7.6, y: 16.2, z: 36.2, sx: 21, sy: 12, px:  14, py: 13,  pz: 2, op: 0.80, v: 1, role: 'arch', tint: '#dbe7ff' },
    { x:   3.8, y:  5.6, z: 37.2, sx: 22, sy: 11, px:   9, py: -11, pz: 2, op: 0.78, v: 0, role: 'floor', tint: '#95b0d6' },

    // Inner storybook framing clouds (z ≈ 28..33, linger softly as you enter village)
    { x: -12.6, y:  8.6, z: 32.8, sx: 21, sy: 13, px: -18, py: 1.0, pz: -1, op: 0.82, v: 0, role: 'wall', tint: '#c7d9f6' },
    { x:  12.4, y:  8.4, z: 32.2, sx: 21, sy: 13, px:  18, py: 1.2, pz: -1, op: 0.82, v: 1, role: 'wall', tint: '#c7d9f6' },
    { x:  -6.8, y: 14.8, z: 31.6, sx: 18, sy: 11, px: -13, py: 11,  pz: -1, op: 0.72, v: 1, role: 'arch', tint: '#d9e6ff' },
    { x:   6.8, y: 14.5, z: 31.0, sx: 18, sy: 11, px:  13, py: 11,  pz: -1, op: 0.70, v: 0, role: 'arch', tint: '#d9e6ff' },
    { x: -10.8, y:  5.2, z: 29.8, sx: 17, sy: 10, px: -15, py: -6,  pz: -2, op: 0.66, v: 1, role: 'floor', tint: '#a5bddf' },
    { x:  11.0, y:  5.0, z: 29.4, sx: 17, sy: 10, px:  15, py: -6,  pz: -2, op: 0.66, v: 0, role: 'floor', tint: '#a5bddf' },

    // Far subtle outer wisps framing the village approach (z ≈ 22..26)
    { x: -15.2, y:  9.8, z: 25.0, sx: 19, sy: 12, px: -16, py: 2.5, pz: -2, op: 0.56, v: 2, role: 'edge', tint: '#bad0ee' },
    { x:  15.6, y:  9.4, z: 24.4, sx: 19, sy: 12, px:  16, py: 2.5, pz: -2, op: 0.56, v: 2, role: 'edge', tint: '#bad0ee' },
    { x:   0.2, y: 16.0, z: 23.8, sx: 22, sy: 11, px:   2, py: 11,  pz: -2, op: 0.52, v: 2, role: 'edge', tint: '#cedff8' },
  ];

  const mobileSpecs = [
    // 1 soft opening veil
    { x:  -0.8, y: 12.2, z: 42.0, sx: 27, sy: 17, px:  -9, py:  5.0, pz: -3, op: 0.66, v: 2, role: 'veil', tint: '#d0dff8' },
    // Near parting walls + arch + floor
    { x: -11.5, y: 12.8, z: 44.5, sx: 25, sy: 16, px: -22, py:  2.2, pz:  4, op: 0.92, v: 0, role: 'wall', tint: '#d2e0fa' },
    { x:  11.0, y: 12.4, z: 43.8, sx: 25, sy: 16, px:  22, py:  2.2, pz:  4, op: 0.90, v: 1, role: 'wall', tint: '#cfe0fa' },
    { x:  -0.5, y: 20.0, z: 43.0, sx: 27, sy: 15, px:   0, py: 15.0, pz:  3, op: 0.88, v: 0, role: 'arch', tint: '#dce8ff' },
    { x:   0.0, y:  5.6, z: 42.6, sx: 27, sy: 12, px:   0, py: -11,  pz:  3, op: 0.84, v: 1, role: 'floor', tint: '#9cb6da' },
    // Mid corridor curtains
    { x: -11.8, y: 10.2, z: 37.6, sx: 24, sy: 15, px: -21, py:  1.5, pz:  2, op: 0.88, v: 1, role: 'wall', tint: '#cadbf7' },
    { x:  11.8, y: 10.0, z: 37.0, sx: 24, sy: 15, px:  21, py:  1.5, pz:  2, op: 0.86, v: 0, role: 'wall', tint: '#c9daf7' },
    { x:   0.0, y: 17.0, z: 36.2, sx: 24, sy: 13, px:   2, py: 13.0, pz:  2, op: 0.78, v: 1, role: 'arch', tint: '#dbe7ff' },
    // Inner approach wisps
    { x: -12.6, y:  8.4, z: 31.8, sx: 22, sy: 14, px: -18, py:  1.0, pz: -1, op: 0.78, v: 0, role: 'wall', tint: '#c7d9f6' },
    { x:  12.6, y:  8.2, z: 31.2, sx: 22, sy: 14, px:  18, py:  1.0, pz: -1, op: 0.78, v: 1, role: 'wall', tint: '#c7d9f6' },
    { x: -10.5, y:  5.0, z: 29.0, sx: 18, sy: 11, px: -15, py: -6.0, pz: -2, op: 0.62, v: 2, role: 'edge', tint: '#a5bddf' },
    { x:  10.8, y:  4.9, z: 28.6, sx: 18, sy: 11, px:  15, py: -6.0, pz: -2, op: 0.62, v: 2, role: 'edge', tint: '#a5bddf' },
  ];

  const specs = isMobile ? mobileSpecs : desktopSpecs;
  const items = specs.map((s, idx) => {
    const mat = new THREE.SpriteMaterial({
      map: textures[s.v],
      color: new THREE.Color(s.tint),
      transparent: true,
      opacity: s.op,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(s.x, s.y, s.z);
    sprite.scale.set(s.sx, s.sy, 1);
    sprite.material.rotation = (idx % 2 === 0 ? 1 : -1) * (0.04 + (idx % 3) * 0.03);
    sprite.renderOrder = s.role === 'veil' ? 9 : 8;
    introCloudsGroup.add(sprite);

    return {
      sprite,
      mat,
      spec: s,
      phase: idx * 1.13 + 0.4,
      baseRot: sprite.material.rotation,
    };
  });

  let progress = 0;
  let lastElapsed = 0;

  function applyLayout(elapsed = 0) {
    const p = progress;
    if (p >= 0.99) {
      introCloudsGroup.visible = false;
      return;
    }
    introCloudsGroup.visible = true;

    // Auto-adapt corridor depth & vertical spread on portrait screens (e.g. 390×844)
    // so the camera starts genuinely nestled inside clouds instead of behind them.
    const aspect =
      typeof window !== 'undefined' && window.innerHeight > 0
        ? window.innerWidth / window.innerHeight
        : 1.77;
    const portraitT = THREE.MathUtils.clamp((1.0 - aspect) / 0.58, 0, 1);
    const zShift = portraitT * 24.5;
    const ySpread = 1.0 + portraitT * 0.32;
    const flankScale = 1.2 + portraitT * 0.25;

    const partEase = 1.0 - Math.pow(1.0 - p, 2.25);
    const expandEase = 1.0 + p * 0.36;
    const veilFade = smoothstep(0.46, 0.0, p);
    const wallFade = smoothstep(0.98, 0.42, p);
    const edgeFade = smoothstep(0.96, 0.26, p);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const s = it.spec;
      const driftX = Math.sin(elapsed * 0.35 + it.phase) * 0.45;
      const driftY = Math.cos(elapsed * 0.28 + it.phase * 1.3) * 0.28;

      // Extra lower pillow coverage on portrait mobile so there's zero dark gap below the village
      const floorDrop = s.role === 'floor' ? -portraitT * 3.8 : 0;

      it.sprite.position.set(
        s.x + s.px * partEase + driftX,
        (s.y - 10.0) * ySpread + 10.0 + floorDrop + s.py * partEase + driftY,
        s.z + zShift + s.pz * partEase
      );

      const scaleMult =
        s.role === 'veil'
          ? (1.0 + portraitT * 0.22) * (1.0 + p * 0.65)
          : flankScale * expandEase;
      it.sprite.scale.set(s.sx * scaleMult, s.sy * scaleMult, 1);
      it.mat.rotation = it.baseRot + Math.sin(elapsed * 0.2 + it.phase) * 0.035;

      const fade = s.role === 'veil' ? veilFade : s.role === 'edge' ? edgeFade : wallFade;
      it.mat.opacity = Math.min(1.0, s.op * fade * 1.05);
    }
  }

  applyLayout(0);

  return {
    group: introCloudsGroup,
    setProgress(p) {
      progress = THREE.MathUtils.clamp(Number.isFinite(p) ? p : 0, 0, 1);
      applyLayout(lastElapsed);
    },
    update(elapsed) {
      lastElapsed = elapsed;
      if (!introCloudsGroup.visible) return;
      applyLayout(elapsed);
    },
  };
}

function createSnowGlobeDome() {
  const domeGroup = new THREE.Group();
  domeGroup.name = 'crystal-snow-globe-dome';
  domeGroup.visible = false;

  const radius = 14.2;
  const centerY = 0.2;
  // Slightly past equator so glass settles snugly around brass pedestal rim
  const glassGeo = new THREE.SphereGeometry(radius, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.53);
  const glassMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uLightDir1: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
      uLightDir2: { value: new THREE.Vector3(-0.68, 0.45, 0.58).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      varying float vLocalY;

      void main() {
        vLocalY = position.y;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDirWorld = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform float uTime;
      uniform vec3 uLightDir1;
      uniform vec3 uLightDir2;
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      varying float vLocalY;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(vViewDirWorld);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

        // Crisp heirloom crystal fresnel rim
        float fresnel = pow(1.0 - ndotv, 3.0);
        float innerGlass = 0.018;

        // Soft curved studio & moonlight specular reflections
        vec3 H1 = normalize(uLightDir1 + V);
        float spec1 = pow(max(dot(N, H1), 0.0), 42.0) * 0.78;
        float broad1 = pow(max(dot(N, H1), 0.0), 8.5) * 0.14;

        vec3 H2 = normalize(uLightDir2 + V);
        float spec2 = pow(max(dot(N, H2), 0.0), 28.0) * 0.36;

        // Subtle curved arc reflection reminiscent of heirloom blown glass
        float arcBand = exp(-pow((N.x + N.y * 0.55 - 0.56) * 8.0, 2.0)) * smoothstep(0.15, 0.85, N.y) * smoothstep(0.0, 0.5, N.z + 0.35);

        // Delicate frosty sheen near the brass rim seam
        float rimSeam = exp(-pow((vLocalY + 0.9) * 1.4, 2.0)) * 0.28;

        vec3 col = vec3(0.76, 0.90, 1.0) * (fresnel * 0.85 + innerGlass + rimSeam);
        col += vec3(1.0, 0.97, 0.90) * (spec1 + broad1 * 0.6);
        col += vec3(0.68, 0.88, 1.0) * (spec2 + arcBand * 0.24);

        // Faint golden inner warmth tint along very bottom curve from village glow
        float warmBounce = smoothstep(3.5, -1.0, vLocalY) * fresnel * 0.24;
        col += vec3(1.0, 0.78, 0.45) * warmBounce;

        float alpha = (innerGlass + fresnel * 0.52 + spec1 * 0.68 + spec2 * 0.35 + broad1 * 0.12 + arcBand * 0.18 + rimSeam) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
      }
    `,
  });

  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.y = centerY;
  glassMesh.renderOrder = 6;
  domeGroup.add(glassMesh);

  // Subtle glistening inner rim ring seated along pedestal edge
  const rimGeo = new THREE.TorusGeometry(radius * Math.sin(Math.PI * 0.52), 0.11, 14, 96);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshBasicMaterial({
    color: '#d8edff',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.position.y = centerY + radius * Math.cos(Math.PI * 0.52);
  rimMesh.renderOrder = 6;
  domeGroup.add(rimMesh);

  // Back inner subtle edge contour so dome reads crisply against aurora & dark sky
  const backGeo = new THREE.SphereGeometry(radius - 0.06, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.53);
  const backMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDirWorld = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vNormalWorld;
      varying vec3 vViewDirWorld;
      void main() {
        float ndotv = abs(dot(normalize(vNormalWorld), normalize(vViewDirWorld)));
        float fresnel = pow(1.0 - ndotv, 4.2);
        vec3 col = vec3(0.65, 0.86, 1.0);
        gl_FragColor = vec4(col, fresnel * 0.24 * uOpacity);
      }
    `,
  });
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.position.y = centerY;
  backMesh.renderOrder = 1;
  domeGroup.add(backMesh);

  let targetAlpha = 0;
  let currentAlpha = 0;
  let visibleFlag = false;

  return {
    group: domeGroup,
    setVisible(visible) {
      visibleFlag = Boolean(visible);
      targetAlpha = visibleFlag ? 1 : 0;
      if (visibleFlag) domeGroup.visible = true;
    },
    isVisible() {
      return visibleFlag;
    },
    update(elapsed, dt) {
      if (Math.abs(targetAlpha - currentAlpha) > 0.001) {
        const rate = 1.0 - Math.exp(-dt * 5.2);
        currentAlpha += (targetAlpha - currentAlpha) * rate;
        if (Math.abs(targetAlpha - currentAlpha) <= 0.002) {
          currentAlpha = targetAlpha;
        }
        glassMat.uniforms.uOpacity.value = currentAlpha;
        backMat.uniforms.uOpacity.value = currentAlpha;
        rimMat.opacity = currentAlpha * 0.28;
        if (currentAlpha === 0 && !visibleFlag) {
          domeGroup.visible = false;
        }
      }
      glassMat.uniforms.uTime.value = elapsed;
    },
  };
}

export function createAtmosphere(scene, textures = {}, options = {}) {
  const isMobile = Boolean(options.isMobile);

  const group = new THREE.Group();
  group.name = 'atmosphere-root';

  const skyGroup = new THREE.Group();
  skyGroup.name = 'sky-group';
  group.add(skyGroup);

  const fallbackSprite = createFallbackSoftSprite();
  const glowTex = textures.softGlowSprite || fallbackSprite;
  const snowTex = textures.snowflakeSprite || fallbackSprite;
  const smokeTex = textures.smokeSprite || fallbackSprite;

  // 1. Twilight Arctic Sky Dome
  const moonPos = new THREE.Vector3(15, 13.5, -42);
  const sky = createSkyDome(moonPos);
  skyGroup.add(sky.mesh);

  // 2. Luminous Winter Moon
  const moon = createMoon(moonPos, glowTex);
  skyGroup.add(moon.group);

  // 3. Twinkling Starfield
  const starfield = createStarfield(isMobile ? 750 : 1450);
  skyGroup.add(starfield.points);

  // 4. Animated Aurora Borealis
  const aurora = createAurora();
  skyGroup.add(aurora.group);

  // 5. Silky 2-Layer Falling Snow
  const fineSnow = createSnowLayer(
    isMobile ? 700 : 1250,
    {
      radius: 26,
      minY: -1.5,
      maxY: 22.5,
      baseSize: 0.78,
      maxPointSize: 9.0,
      speedMin: 0.72,
      speedMax: 1.38,
      swayAmp: 0.85,
      opacity: 0.62,
      isBokeh: false,
    },
    snowTex
  );
  fineSnow.points.name = 'snow-fine-layer';
  group.add(fineSnow.points);

  const bokehSnow = createSnowLayer(
    isMobile ? 48 : 85,
    {
      radius: 21,
      minY: -1.2,
      maxY: 19.5,
      baseSize: 1.55,
      maxPointSize: 18.0,
      speedMin: 0.42,
      speedMax: 0.86,
      swayAmp: 1.35,
      opacity: 0.26,
      isBokeh: true,
    },
    snowTex
  );
  bokehSnow.points.name = 'snow-bokeh-layer';
  group.add(bokehSnow.points);

  // 6. Floating Golden Magic Sparkles
  const sparkles = createMagicSparkles(isMobile ? 80 : 145);
  group.add(sparkles.points);

  // 7. Curling Chimney Smoke
  const chimneySmoke = createChimneySmoke(smokeTex, isMobile);
  group.add(chimneySmoke.group);

  // 8. Festive Fireworks System
  const fireworks = createFireworksSystem(glowTex, isMobile);
  group.add(fireworks.group);

  // 8b. Joyful Gift-Unwrapping Sparkle Fountain
  const giftBursts = createGiftBurstSystem(glowTex, isMobile);
  group.add(giftBursts.group);

  // 9. Toggleable Crystal Snow-Globe Dome
  const dome = createSnowGlobeDome();
  group.add(dome.group);

  // 10. Stylized Moonlit Intro Cloud Fly-Through Corridor (auto-hides when p >= 0.99)
  const introClouds = createIntroClouds(isMobile);
  group.add(introClouds.group);

  // Snow intensity state (1.0 gentle default, 2.0 heavy snowfall)
  let targetSnowMultiplier = 1.0;
  let currentSnowMultiplier = 1.0;
  let snowFallDist = 0;
  let snowWindDist = 0;

  function setSnowIntensity(mode) {
    if (typeof mode === 'number' && Number.isFinite(mode)) {
      targetSnowMultiplier = THREE.MathUtils.clamp(mode, 0.5, 2.0);
    } else if (mode === 'heavy' || mode === 'blizzard') {
      targetSnowMultiplier = 2.0;
    } else if (mode === 'light') {
      targetSnowMultiplier = 0.65;
    } else {
      targetSnowMultiplier = 1.0;
    }
  }

  return {
    group,
    skyGroup,
    setChimneys(chimneys) {
      chimneySmoke.setChimneys(chimneys);
    },
    launchFirework(targetPos) {
      fireworks.launchFirework(targetPos);
    },
    launchSalvo(count = 3) {
      fireworks.launchSalvo(count);
    },
    spawnGiftBurst(worldPos, accentColor = '#f6d38a') {
      giftBursts.spawnGiftBurst(worldPos, accentColor);
    },
    setGlobeVisible(visible) {
      dome.setVisible(visible);
    },
    setSnowIntensity,
    isGlobeVisible() {
      return dome.isVisible();
    },
    setIntroCloudProgress(p) {
      introClouds.setProgress(p);
    },
    update(elapsed, dt) {
      const safeDt = Math.min(Math.max(dt || 0.016, 0), 0.1);

      sky.material.uniforms.uTime.value = elapsed;
      moon.update(elapsed);
      starfield.update(elapsed);
      aurora.update(elapsed);

      // Smooth snow intensity transition
      const lerpAmt = 1.0 - Math.exp(-safeDt * 2.5);
      currentSnowMultiplier += (targetSnowMultiplier - currentSnowMultiplier) * lerpAmt;

      const fallSpeed = 1.15 * (0.68 + currentSnowMultiplier * 0.62);
      const windSpeed = 0.34 * (0.55 + currentSnowMultiplier * 0.72);
      snowFallDist += fallSpeed * safeDt;
      snowWindDist += windSpeed * safeDt;

      const fineDensity = THREE.MathUtils.clamp(0.32 + currentSnowMultiplier * 0.36, 0.35, 1.0);
      const bokehDensity = THREE.MathUtils.clamp(0.26 + currentSnowMultiplier * 0.38, 0.3, 1.0);

      fineSnow.material.uniforms.uTime.value = elapsed;
      fineSnow.material.uniforms.uFallDist.value = snowFallDist;
      fineSnow.material.uniforms.uWindDist.value = snowWindDist;
      fineSnow.material.uniforms.uDensity.value = fineDensity;
      fineSnow.material.uniforms.uSwayAmp.value = 0.68 + currentSnowMultiplier * 0.34;
      fineSnow.material.uniforms.uOpacity.value = Math.min(0.84, 0.44 + currentSnowMultiplier * 0.18);

      bokehSnow.material.uniforms.uTime.value = elapsed;
      bokehSnow.material.uniforms.uFallDist.value = snowFallDist * 0.85;
      bokehSnow.material.uniforms.uWindDist.value = snowWindDist * 0.9;
      bokehSnow.material.uniforms.uDensity.value = bokehDensity;
      bokehSnow.material.uniforms.uSwayAmp.value = 1.05 + currentSnowMultiplier * 0.55;
      bokehSnow.material.uniforms.uOpacity.value = Math.min(0.46, 0.18 + currentSnowMultiplier * 0.08);

      sparkles.update(elapsed);
      chimneySmoke.update(elapsed, safeDt);
      fireworks.update(elapsed, safeDt);
      giftBursts.update(elapsed, safeDt);
      dome.update(elapsed, safeDt);
      introClouds.update(elapsed);
    },
  };
}
