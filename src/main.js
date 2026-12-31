import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createTextures } from './textures.js';
import { createTerrain, getTerrainHeight, ISLAND_RADIUS, POND_CENTER, POND_RX, POND_RZ, ICE_LEVEL } from './world/terrain.js';
import { createVillage } from './world/houses.js';
import { createProps } from './world/props.js';
import { createKitties } from './world/kitties.js';
import { createAtmosphere } from './world/effects.js';
import { createMusicBox } from './audio.js';
import { GIFTS } from './gifts.js';
import { initUI } from './ui.js';

const CAMERA_PRESETS = [
  {
    label: 'Обзор',
    dir: new THREE.Vector3(1.5, 7.2, 30.8).sub(new THREE.Vector3(-0.1, 1.15, 0.0)).normalize(),
    baseDist: new THREE.Vector3(1.5, 7.2, 30.8).distanceTo(new THREE.Vector3(-0.1, 1.15, 0.0)),
    target: new THREE.Vector3(-0.1, 1.15, 0.0),
    portraitTargetYOffset: 0.3,
    portraitScale: 0.85
  },
  {
    label: 'Деревня',
    dir: new THREE.Vector3(-5.8, 6.4, 14.2).sub(new THREE.Vector3(0.2, 1.3, 0.2)).normalize(),
    baseDist: new THREE.Vector3(-5.8, 6.4, 14.2).distanceTo(new THREE.Vector3(0.2, 1.3, 0.2)),
    target: new THREE.Vector3(0.2, 1.3, 0.2),
    portraitTargetYOffset: 0.4,
    portraitScale: 0.78
  },
  {
    label: 'Ёлка',
    dir: new THREE.Vector3(2.4, 3.6, 6.9).sub(new THREE.Vector3(-0.8, 2.5, -0.4)).normalize(),
    baseDist: new THREE.Vector3(2.4, 3.6, 6.9).distanceTo(new THREE.Vector3(-0.8, 2.5, -0.4)),
    target: new THREE.Vector3(-0.8, 2.5, -0.4),
    portraitTargetYOffset: 0.2,
    portraitScale: 0.65
  },
  {
    label: 'Домики',
    dir: new THREE.Vector3(12.2, 7.2, 9.6).sub(new THREE.Vector3(-0.8, 1.8, -2.2)).normalize(),
    baseDist: new THREE.Vector3(12.2, 7.2, 9.6).distanceTo(new THREE.Vector3(-0.8, 1.8, -2.2)),
    target: new THREE.Vector3(-0.8, 1.8, -2.2),
    portraitTargetYOffset: 0.5,
    portraitScale: 0.85
  }
];

function detectMobile() {
  return window.innerWidth <= 768 || navigator.maxTouchPoints > 1;
}

function getResponsiveFov(aspect) {
  if (aspect >= 1.0) return 42;
  const t = THREE.MathUtils.clamp((1.0 - aspect) / 0.58, 0, 1);
  return THREE.MathUtils.lerp(42, 54, t);
}

function getFramedDistance(baseDist, aspect, portraitScale = 1.0) {
  if (aspect >= 1.05) return baseDist;
  const fovRad = THREE.MathUtils.degToRad(getResponsiveFov(aspect));
  const refFovRad = THREE.MathUtils.degToRad(42);
  const refHalfTanH = Math.tan(refFovRad * 0.5) * 1.28;
  const curHalfTanH = Math.tan(fovRad * 0.5) * Math.max(aspect, 0.38);
  const ratio = refHalfTanH / curHalfTanH;
  const blendedRatio = THREE.MathUtils.lerp(1.0, ratio, portraitScale);
  return baseDist * blendedRatio;
}

function computePresetPose(index, aspect) {
  const safeIdx = ((index % CAMERA_PRESETS.length) + CAMERA_PRESETS.length) % CAMERA_PRESETS.length;
  const preset = CAMERA_PRESETS[safeIdx];
  const dist = getFramedDistance(preset.baseDist, aspect, preset.portraitScale);
  const target = preset.target.clone();
  if (aspect < 1.0) {
    target.y += preset.portraitTargetYOffset * THREE.MathUtils.clamp((1.0 - aspect) / 0.58, 0, 1);
  }
  const position = target.clone().addScaledVector(preset.dir, dist);
  return { position, target, label: preset.label, index: safeIdx };
}

const INTRO_DURATION = 3.8;

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) * 0.5;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function computeIntroPose(progress, aspect) {
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  const eased = THREE.MathUtils.lerp(easeInOutSine(p), easeOutCubic(p), 0.55);
  const landing = computePresetPose(0, aspect);

  // Start gracefully behind & above the landing pose on both desktop and portrait phones
  // (desktop glides forward ~52.8 -> 30.8; portrait glides forward ~80 -> 60)
  const t = aspect < 1.0 ? THREE.MathUtils.clamp((1.0 - aspect) / 0.58, 0, 1) : 0;
  const startPos = new THREE.Vector3(
    landing.position.x - THREE.MathUtils.lerp(4.2, 2.5, t),
    landing.position.y + THREE.MathUtils.lerp(7.2, 5.4, t),
    landing.position.z + THREE.MathUtils.lerp(22.0, 20.0, t)
  );
  const startTarget = landing.target.clone().add(
    new THREE.Vector3(0.0, THREE.MathUtils.lerp(0.8, 0.6, t), -1.0)
  );

  const pos = new THREE.Vector3().lerpVectors(startPos, landing.position, eased);
  const target = new THREE.Vector3().lerpVectors(startTarget, landing.target, eased);

  // Graceful cinematic horizontal sweep & gentle downward swoop arc
  const arcBell = Math.sin(p * Math.PI);
  pos.x += arcBell * (aspect < 1.0 ? 1.6 : 4.2);
  pos.y += arcBell * 1.35;

  return { position: pos, target, progress: p };
}

function toVec3(input) {
  if (Array.isArray(input)) {
    return new THREE.Vector3(input[0] ?? 0, input[1] ?? 0, input[2] ?? 0);
  }
  if (input && typeof input === 'object') {
    return new THREE.Vector3(input.x ?? 0, input.y ?? 0, input.z ?? 0);
  }
  return new THREE.Vector3();
}

function bootstrap() {
  const isMobile = detectMobile();
  const canvas = document.getElementById('scene-canvas');

  let snowMode = 'gentle';
  let currentPreset = 0;
  let contextLost = false;
  let pendingGiftTimer = null;
  let hoveredGiftIndex = -1;

  const musicBox = createMusicBox();
  let atmosphere = null;
  let props = null;
  let kitties = null;

  const ui = initUI(GIFTS, {
    onGiftClose: (idx) => {
      if (idx >= 0) props?.closeGift?.(idx);
      kitties?.releaseGather?.();
    },
    onGiftChange: (nextIdx, prevIdx) => {
      if (prevIdx >= 0 && prevIdx !== nextIdx) props?.closeGift?.(prevIdx);
      const gift = GIFTS[nextIdx];
      const pos = props?.openGift?.(nextIdx);
      musicBox.playChime();
      if (pos) {
        if (atmosphere?.spawnGiftBurst) {
          atmosphere.spawnGiftBurst(pos, gift?.accent || '#f6d38a');
        }
        kitties?.gatherAt?.(pos);
      }
    }
  });

  if (!canvas) {
    ui.showWebGLError('Не удалось найти область отображения 3D-открытки.');
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
  } catch (err) {
    console.error('WebGL initialization failed:', err);
    ui.showWebGLError('Ваш браузер или устройство не поддерживает WebGL. Попробуйте обновить браузер.');
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060d1f);
  scene.fog = new THREE.FogExp2(0x0b1730, 0.0115);

  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  const camera = new THREE.PerspectiveCamera(getResponsiveFov(aspect), aspect, 0.25, 260);

  const initialPose = computeIntroPose(0, aspect);
  camera.position.copy(initialPose.position);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(initialPose.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 6.5;
  controls.maxDistance = Math.max(58, Math.ceil(getFramedDistance(ISLAND_RADIUS * 2.85, aspect, 1.0) * 1.25));
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.autoRotate = false;
  controls.update();

  // Magical cinematic lighting: cool silver moonlight vs warm golden village glow
  const hemiLight = new THREE.HemisphereLight(0x88b4ff, 0x26324d, 0.62);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xbfd8ff, 1.15);
  moonLight.position.set(18, 22, -20);
  moonLight.castShadow = true;
  const shadowSize = isMobile ? 1024 : 2048;
  moonLight.shadow.mapSize.set(shadowSize, shadowSize);
  moonLight.shadow.camera.left = -16;
  moonLight.shadow.camera.right = 16;
  moonLight.shadow.camera.top = 16;
  moonLight.shadow.camera.bottom = -16;
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 65;
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.035;
  scene.add(moonLight);

  const frontFillLight = new THREE.DirectionalLight(0xffd7b0, 0.35);
  frontFillLight.position.set(-12, 10, 18);
  frontFillLight.castShadow = false;
  scene.add(frontFillLight);

  const villageHeartLight = new THREE.PointLight(0xffb45c, 2.2, 16, 1.5);
  villageHeartLight.position.set(-0.8, 2.8, -0.4);
  villageHeartLight.castShadow = false;
  scene.add(villageHeartLight);

  const pondRimLight = new THREE.PointLight(0x78c8ff, 0.9, 10, 1.8);
  pondRimLight.position.set(1.8, 1.5, 4.6);
  pondRimLight.castShadow = false;
  scene.add(pondRimLight);

  // Build world modules
  const textures = createTextures();

  const terrain = createTerrain(textures, { isMobile });
  scene.add(terrain.group);

  const village = createVillage(textures, getTerrainHeight, { isMobile });
  scene.add(village.group);

  props = createProps(textures, getTerrainHeight, { isMobile });
  scene.add(props.group);

  kitties = createKitties(
    textures,
    getTerrainHeight,
    { POND_CENTER, POND_RX, POND_RZ, ICE_LEVEL },
    { isMobile }
  );
  scene.add(kitties.group);

  atmosphere = createAtmosphere(scene, textures, { isMobile });
  scene.add(atmosphere.group);
  atmosphere.setChimneys(village.chimneys || []);
  atmosphere.setSnowIntensity(snowMode);
  atmosphere.setGlobeVisible(false);
  atmosphere.setIntroCloudProgress?.(0);

  // Start badge & whisper hint softly hidden inside clouds; reveal cleanly during/after landing
  ui.setBadgeVisible?.(false);
  ui.setHintVisible?.(false);

  if (props.heroTreeTop) {
    villageHeartLight.position.set(
      props.heroTreeTop.x,
      Math.max(2.6, props.heroTreeTop.y * 0.62),
      props.heroTreeTop.z
    );
  }

  // Selective-feel post-processing (fallback safely to plain renderer if unsupported)
  let composer = null;
  let bloomPass = null;
  let useComposer = false;

  try {
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    const bloomScale = isMobile ? 0.5 : 1.0;

    composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * bloomScale)), Math.max(1, Math.floor(height * bloomScale))),
      0.34,
      0.52,
      0.90
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    composer.setSize(width, height);
    useComposer = true;
  } catch (err) {
    console.warn('EffectComposer unavailable, falling back to direct WebGL rendering:', err);
    composer = null;
    bloomPass = null;
    useComposer = false;
  }

  // Cinematic cloud fly-through intro state
  const intro = {
    active: true,
    manual: false,
    warmupFrames: 0,
    elapsed: 0,
    progress: 0,
    fireworkFired: false,
    badgeShown: false,
    hintShown: false,
    cloudFadeActive: false,
    cloudFadeElapsed: 0,
    cloudFadeStart: 0,
    cloudFadeDuration: 0.35
  };

  function applyIntroVisuals(p) {
    atmosphere?.setIntroCloudProgress?.(p);

    if (p >= 0.55 && !intro.badgeShown) {
      intro.badgeShown = true;
      ui.setBadgeVisible?.(true);
    } else if (p < 0.55 && intro.manual) {
      intro.badgeShown = false;
      ui.setBadgeVisible?.(false);
    }

    if (p >= 0.90 && !intro.hintShown) {
      intro.hintShown = true;
      ui.setHintVisible?.(true);
    } else if (p < 0.90 && intro.manual) {
      intro.hintShown = false;
      ui.setHintVisible?.(false);
    }
  }

  function interruptIntro() {
    if (!intro.active && !intro.manual) return;
    const wasAt = intro.progress;
    intro.active = false;
    intro.manual = false;
    if (wasAt < 0.99) {
      intro.cloudFadeActive = true;
      intro.cloudFadeElapsed = 0;
      intro.cloudFadeStart = wasAt;
    } else {
      atmosphere?.setIntroCloudProgress?.(1);
    }
    if (!intro.badgeShown) {
      intro.badgeShown = true;
      ui.setBadgeVisible?.(true);
    }
    if (!intro.hintShown) {
      intro.hintShown = true;
      ui.setHintVisible?.(true);
    }
  }

  // Smooth camera transition state (used by setPreset debug helper)
  const transition = {
    active: false,
    elapsed: 0,
    duration: 1.15,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3()
  };

  function cancelTransition() {
    transition.active = false;
  }

  controls.addEventListener('start', () => {
    cancelTransition();
    interruptIntro();
  });

  // Gift unwrapping helper (animated lid pop + golden sparkle burst + modal reveal)
  function triggerGiftOpen(index, delayMs = 380) {
    const maxCount = Math.min(props?.giftCount ?? GIFTS.length, GIFTS.length);
    if (maxCount <= 0) return -1;
    const safeIdx = ((Math.floor(index) % maxCount) + maxCount) % maxCount;
    const gift = GIFTS[safeIdx];

    if (pendingGiftTimer) {
      window.clearTimeout(pendingGiftTimer);
      pendingGiftTimer = null;
    }

    musicBox.playChime();
    const worldPos = props?.openGift?.(safeIdx);
    if (worldPos) {
      if (atmosphere?.spawnGiftBurst) {
        atmosphere.spawnGiftBurst(worldPos, gift?.accent || '#f6d38a');
      }
      kitties?.gatherAt?.(worldPos);
    }
    ui.hideGiftHint();

    if (delayMs > 0) {
      pendingGiftTimer = window.setTimeout(() => {
        pendingGiftTimer = null;
        ui.openGift(safeIdx);
      }, delayMs);
    } else {
      ui.openGift(safeIdx);
    }
    return safeIdx;
  }

  // Raycaster for hovering & tapping the 3 gift boxes under the tree
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function pickGiftAtClient(clientX, clientY) {
    const hitboxes = props?.giftHitboxes;
    if (!hitboxes || hitboxes.length === 0) return -1;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -1;

    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(hitboxes, false);
    if (hits.length === 0) return -1;

    const idx = hits[0].object?.userData?.giftIndex;
    return typeof idx === 'number' && idx >= 0 && idx < GIFTS.length ? idx : -1;
  }

  function updateHover(index) {
    if (index === hoveredGiftIndex) return;
    hoveredGiftIndex = index;
    props?.setHoveredGift?.(index);
    canvas.style.cursor = index >= 0 ? 'pointer' : 'grab';
  }

  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDownTime = 0;
  let activePointerId = null;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || ui.isGiftModalOpen()) return;
    const hit = pickGiftAtClient(e.clientX, e.clientY);
    updateHover(hit);
  });

  canvas.addEventListener('pointerleave', () => {
    updateHover(-1);
  });

  canvas.addEventListener('pointerdown', (e) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    pointerDownTime = performance.now();
    activePointerId = e.pointerId;
    if (intro.active) interruptIntro();
  });

  canvas.addEventListener('wheel', () => {
    if (intro.active) interruptIntro();
  }, { passive: true });

  canvas.addEventListener('pointerup', (e) => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    activePointerId = null;

    if (ui.isGiftModalOpen()) return;

    const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    const duration = performance.now() - pointerDownTime;

    // Ignore orbit drags / long holds
    if (moved >= 8 || duration >= 450) return;

    const giftIndex = pickGiftAtClient(e.clientX, e.clientY);
    if (giftIndex >= 0) {
      lastTapTime = 0;
      triggerGiftOpen(giftIndex, 380);
      return;
    }

    // Double-tap on empty sky launches a celebratory firework burst
    const now = performance.now();
    const dtTap = now - lastTapTime;
    const distTap = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY);

    if (dtTap > 40 && dtTap < 320 && distTap < 32) {
      atmosphere?.launchFirework();
      musicBox.playFireworkPop();
      lastTapTime = 0;
    } else {
      lastTapTime = now;
      lastTapX = e.clientX;
      lastTapY = e.clientY;
    }
  });

  // WebGL context loss & restoration handling
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    console.warn('WebGL context lost.');
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    console.info('WebGL context restored.');
    handleResize();
  });

  function handleResize() {
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    const newAspect = width / height;
    const mobileNow = detectMobile();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, mobileNow ? 1.5 : 2);

    camera.fov = getResponsiveFov(newAspect);
    camera.aspect = newAspect;
    camera.updateProjectionMatrix();

    controls.maxDistance = Math.max(58, Math.ceil(getFramedDistance(ISLAND_RADIUS * 2.85, newAspect, 1.0) * 1.25));

    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);

    if (useComposer && composer && bloomPass) {
      const bloomScale = mobileNow ? 0.5 : 1.0;
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(width * bloomScale)),
        Math.max(1, Math.floor(height * bloomScale))
      );
    }
  }

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => {
    window.setTimeout(handleResize, 120);
  });

  // Render helper with runtime fallback
  function renderFrame() {
    if (contextLost) return;
    if (useComposer && composer) {
      try {
        composer.render();
        return;
      } catch (err) {
        console.warn('EffectComposer failed during render, switching to plain renderer:', err);
        useComposer = false;
      }
    }
    renderer.render(scene, camera);
  }

  // Main animation loop
  const clock = new THREE.Clock();
  let smoothedFps = 60;
  let lastFrameMs = performance.now();
  let loaderHidden = false;
  let rafId = 0;

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function animate() {
    rafId = window.requestAnimationFrame(animate);

    const nowMs = performance.now();
    const rawDt = (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    if (rawDt > 0.001 && rawDt < 1.0) {
      smoothedFps = THREE.MathUtils.lerp(smoothedFps, 1 / rawDt, 0.08);
    }

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    if (intro.active && !intro.manual) {
      if (loaderHidden) {
        if (intro.warmupFrames < 2) {
          intro.warmupFrames += 1;
        } else {
          intro.elapsed += dt;
          intro.progress = Math.min(1, intro.elapsed / INTRO_DURATION);
        }
      }

      const curAspect = window.innerWidth / Math.max(window.innerHeight, 1);
      const pose = computeIntroPose(intro.progress, curAspect);
      camera.position.copy(pose.position);
      controls.target.copy(pose.target);

      if (intro.progress >= 0.48 && !intro.fireworkFired) {
        intro.fireworkFired = true;
        atmosphere?.launchFirework?.();
        musicBox.playFireworkPop();
      }

      applyIntroVisuals(intro.progress);

      if (intro.progress >= 1) {
        intro.active = false;
        atmosphere?.setIntroCloudProgress?.(1);
      }
    } else if (intro.cloudFadeActive) {
      intro.cloudFadeElapsed += dt;
      const ft = Math.min(1, intro.cloudFadeElapsed / intro.cloudFadeDuration);
      const pFade = THREE.MathUtils.lerp(intro.cloudFadeStart, 1, easeOutCubic(ft));
      intro.progress = pFade;
      atmosphere?.setIntroCloudProgress?.(pFade);
      if (ft >= 1) {
        intro.cloudFadeActive = false;
        atmosphere?.setIntroCloudProgress?.(1);
      }
    } else if (transition.active) {
      transition.elapsed += dt;
      const t = Math.min(1, transition.elapsed / transition.duration);
      const eased = easeInOutCubic(t);
      camera.position.lerpVectors(transition.startPos, transition.endPos, eased);
      controls.target.lerpVectors(transition.startTarget, transition.endTarget, eased);
      if (t >= 1) transition.active = false;
    }

    controls.update();

    // Subtle warm fireplace-like breath on the village heart light & pond shimmer
    villageHeartLight.intensity = 2.15 + Math.sin(elapsed * 2.1) * 0.14 + Math.sin(elapsed * 5.3) * 0.05;
    pondRimLight.intensity = 0.85 + Math.sin(elapsed * 1.4 + 0.7) * 0.12;

    terrain.update?.(elapsed, dt);
    village.update?.(elapsed, dt);
    props.update?.(elapsed, dt);
    kitties.update?.(elapsed, dt);
    atmosphere.update?.(elapsed, dt);

    renderFrame();

    if (!loaderHidden) {
      loaderHidden = true;
      ui.hideLoader();
    }
  }

  // Verification & debug hook
  window.__NEWYEAR_CARD__ = {
    openGift(index = 0) {
      return triggerGiftOpen(index, 0);
    },
    closeGift() {
      ui.closeGift();
    },
    getGiftCount() {
      return props?.giftCount ?? GIFTS.length;
    },
    gatherKittiesAtGift(index = 0, immediate = false) {
      const pos = props?.getGiftWorldPos?.(index);
      if (!pos || !kitties) return null;
      if (immediate) {
        kitties.forceGatherAt?.(pos);
      } else {
        kitties.gatherAt?.(pos);
      }
      renderFrame();
      return kitties.getStates?.() || [];
    },
    releaseKitties() {
      kitties?.releaseGather?.();
    },
    getKittyStates() {
      return kitties?.getStates?.() || [];
    },
    getGiftScreenPositions() {
      const list = props?.getAllGiftWorldPositions?.() || [];
      const rect = canvas.getBoundingClientRect();
      const proj = new THREE.Vector3();
      return list.map(({ index, position }) => {
        proj.copy(position).project(camera);
        const visible = proj.z >= -1 && proj.z <= 1 && proj.x >= -1 && proj.x <= 1 && proj.y >= -1 && proj.y <= 1;
        return {
          index,
          x: Math.round(((proj.x + 1) * 0.5) * rect.width + rect.left),
          y: Math.round(((-proj.y + 1) * 0.5) * rect.height + rect.top),
          visible
        };
      });
    },
    setIntroProgress(p = 0) {
      const clamped = THREE.MathUtils.clamp(Number(p) || 0, 0, 1);
      cancelTransition();
      intro.active = false;
      intro.manual = true;
      intro.cloudFadeActive = false;
      intro.progress = clamped;
      intro.elapsed = clamped * INTRO_DURATION;

      const curAspect = window.innerWidth / Math.max(window.innerHeight, 1);
      const pose = computeIntroPose(clamped, curAspect);
      camera.position.copy(pose.position);
      controls.target.copy(pose.target);
      controls.update();

      applyIntroVisuals(clamped);
      renderFrame();
      return {
        progress: clamped,
        cameraPos: camera.position.toArray().map((n) => Number(n.toFixed(2))),
        target: controls.target.toArray().map((n) => Number(n.toFixed(2)))
      };
    },
    replayIntro() {
      cancelTransition();
      intro.active = true;
      intro.manual = false;
      intro.cloudFadeActive = false;
      intro.warmupFrames = 0;
      intro.elapsed = 0;
      intro.progress = 0;
      intro.fireworkFired = false;
      intro.badgeShown = false;
      intro.hintShown = false;

      ui.setBadgeVisible?.(false);
      ui.setHintVisible?.(false);
      atmosphere?.setIntroCloudProgress?.(0);

      const curAspect = window.innerWidth / Math.max(window.innerHeight, 1);
      const pose = computeIntroPose(0, curAspect);
      camera.position.copy(pose.position);
      controls.target.copy(pose.target);
      controls.update();
      renderFrame();
    },
    setPreset(index) {
      const curAspect = window.innerWidth / Math.max(window.innerHeight, 1);
      const pose = computePresetPose(Number(index) || 0, curAspect);
      currentPreset = pose.index;
      cancelTransition();
      interruptIntro();
      intro.cloudFadeActive = false;
      atmosphere?.setIntroCloudProgress?.(1);
      controls.autoRotate = false;
      camera.position.copy(pose.position);
      controls.target.copy(pose.target);
      controls.update();
      renderFrame();
      return pose;
    },
    setGlobe(visible) {
      const flag = Boolean(visible);
      atmosphere.setGlobeVisible(flag);
      return atmosphere.isGlobeVisible();
    },
    setSnow(mode) {
      const next = mode === 'heavy' ? 'heavy' : 'gentle';
      snowMode = next;
      atmosphere.setSnowIntensity(next);
      return next;
    },
    launchFirework(targetPos) {
      atmosphere.launchFirework(targetPos ? toVec3(targetPos) : undefined);
      musicBox.playFireworkPop();
    },
    launchSalvo(count = 3) {
      atmosphere.launchSalvo(count);
      musicBox.playFireworkPop();
    },
    setCamera(pos, target) {
      cancelTransition();
      interruptIntro();
      intro.cloudFadeActive = false;
      atmosphere?.setIntroCloudProgress?.(1);
      controls.autoRotate = false;
      if (pos) camera.position.copy(toVec3(pos));
      if (target) controls.target.copy(toVec3(target));
      controls.update();
      renderFrame();
    },
    getStats() {
      return {
        triangles: renderer.info.render.triangles,
        calls: renderer.info.render.calls,
        fps: Math.round(smoothedFps),
        aspect: Number((window.innerWidth / Math.max(window.innerHeight, 1)).toFixed(3)),
        cameraPos: [
          Number(camera.position.x.toFixed(2)),
          Number(camera.position.y.toFixed(2)),
          Number(camera.position.z.toFixed(2))
        ],
        target: [
          Number(controls.target.x.toFixed(2)),
          Number(controls.target.y.toFixed(2)),
          Number(controls.target.z.toFixed(2))
        ],
        isMobile,
        globeVisible: atmosphere.isGlobeVisible(),
        snowMode,
        presetIndex: currentPreset,
        giftCount: props?.giftCount ?? GIFTS.length,
        openedGifts: ui.getOpenedCount(),
        giftModalOpen: ui.isGiftModalOpen(),
        useComposer
      };
    }
  };

  window.addEventListener('beforeunload', () => {
    if (pendingGiftTimer) window.clearTimeout(pendingGiftTimer);
    window.cancelAnimationFrame(rafId);
    musicBox.dispose?.();
    textures.dispose?.();
    controls.dispose();
    renderer.dispose();
  });

  animate();
}

bootstrap();
