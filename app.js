import * as THREE from './vendor/three.module.js';

const STORAGE_KEY = 'sky_wish_2027_wishes_v3';

const COLOR_MAP = {
  amber: { hex: '#ffaa33', core: '#ffda85', rim: '#b45309', num: 0xffaa33 },
  rose: { hex: '#fb4f7b', core: '#ff9eb5', rim: '#9f1239', num: 0xfb4f7b },
  sky: { hex: '#28a9ff', core: '#8ed4ff', rim: '#0369a1', num: 0x28a9ff },
  emerald: { hex: '#1ed698', core: '#7af0c6', rim: '#047857', num: 0x1ed698 },
  violet: { hex: '#a855f7', core: '#d4a6ff', rim: '#6b21a8', num: 0xa855f7 },
};

// ---------- State (Zero Fake Wishes) ----------
let wishes = loadWishes();
let selectedColor = 'amber';
let activeWishId = null;

function loadWishes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function saveWishes() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(wishes));
  } catch {
    // ignore storage errors
  }
}

// ---------- Texture Helpers ----------
function makeGlowTexture(inner, mid, outer = 'rgba(0,0,0,0)') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 3, 128, 128, 128);
  g.addColorStop(0, inner);
  g.addColorStop(0.28, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function makeLanternPaperTexture(palette) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, palette.rim);
  g.addColorStop(0.38, palette.hex);
  g.addColorStop(0.78, palette.core);
  g.addColorStop(1.0, palette.hex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(35, 14, 4, 0.2)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 38) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(35, 14, 4, 0.12)';
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWinterSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#01040c');
  g.addColorStop(0.28, '#040d21');
  g.addColorStop(0.5, '#0a1c38');
  g.addColorStop(0.68, '#162e4d');
  g.addColorStop(0.8, '#233b56');
  g.addColorStop(1.0, '#081224');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp icy mist near horizon
  const mist = ctx.createRadialGradient(256, 370, 20, 256, 370, 280);
  mist.addColorStop(0, 'rgba(175, 215, 245, 0.18)');
  mist.addColorStop(1, 'transparent');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrescentMoonTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(112, 124, 14, 128, 128, 92);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.68, '#eef6ff');
  g.addColorStop(1, '#c8daf0');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(162, 106, 74, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Three.js Scene (Transparent over Real Winter Photograph) ----------
const canvas = document.getElementById('skyCanvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 440);
camera.position.set(0, 7.2, 42);

// Keep subtle dummy uniform so animation loop stays clean
const auroraUniforms = { uTime: { value: 0 } };

// Ambient + Moonlight for subtle 3D lantern shading
scene.add(new THREE.AmbientLight(0x88a8c8, 0.72));
const moonLight = new THREE.DirectionalLight(0xdceeff, 0.9);
moonLight.position.set(42, 48, -60);
scene.add(moonLight);

// Twinkling Winter Starfield
const starTex = makeGlowTexture('#ffffff', 'rgba(215,235,255,0.58)');
const starCount = 1700;
const starPos = new Float32Array(starCount * 3);
const starCol = new Float32Array(starCount * 3);
const tmpCol = new THREE.Color();
for (let i = 0; i < starCount; i++) {
  const r = 115 + Math.random() * 95;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.random() * Math.PI * 0.48;
  starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPos[i * 3 + 1] = r * Math.cos(phi) + 2;
  starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  tmpCol.setHSL(0.58 + (Math.random() - 0.5) * 0.28, 0.3, 0.84 + Math.random() * 0.16);
  starCol[i * 3] = tmpCol.r;
  starCol[i * 3 + 1] = tmpCol.g;
  starCol[i * 3 + 2] = tmpCol.b;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
const stars = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({
    size: 1.38,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
);
scene.add(stars);

// Background photo now provides authentic real mountains, pines, aurora & snowy ground.
const groundMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), groundMat);
scene.add(ground);

// ---------- Gentle 3D Falling Winter Snow ----------
const snowCount = 720;
const snowPos = new Float32Array(snowCount * 3);
const snowSpeeds = new Float32Array(snowCount);
const snowPhases = new Float32Array(snowCount);
for (let i = 0; i < snowCount; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 110;
  snowPos[i * 3 + 1] = -8 + Math.random() * 54;
  snowPos[i * 3 + 2] = -55 + Math.random() * 88;
  snowSpeeds[i] = 1.6 + Math.random() * 2.8;
  snowPhases[i] = Math.random() * Math.PI * 2;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPoints = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({
    size: 0.72,
    map: makeGlowTexture('rgba(255,255,255,0.95)', 'rgba(220,240,255,0.4)'),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
scene.add(snowPoints);

// ---------- Delicate Atmospheric Bokeh & Diamond Dust ----------
const bokehCount = 90;
const bokehPos = new Float32Array(bokehCount * 3);
const bokehCol = new Float32Array(bokehCount * 3);
const bokehPhases = new Float32Array(bokehCount);
const bokehSpeeds = new Float32Array(bokehCount);
for (let i = 0; i < bokehCount; i++) {
  bokehPos[i * 3] = (Math.random() - 0.5) * 90;
  bokehPos[i * 3 + 1] = -8 + Math.random() * 44;
  bokehPos[i * 3 + 2] = -25 + Math.random() * 48;
  const isWarm = i % 3 === 0;
  tmpCol.set(isWarm ? 0xffd58a : i % 3 === 1 ? 0x9decf9 : 0xe9d8fd);
  bokehCol[i * 3] = tmpCol.r;
  bokehCol[i * 3 + 1] = tmpCol.g;
  bokehCol[i * 3 + 2] = tmpCol.b;
  bokehPhases[i] = Math.random() * Math.PI * 2;
  bokehSpeeds[i] = 0.25 + Math.random() * 0.55;
}
const bokehGeo = new THREE.BufferGeometry();
bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
bokehGeo.setAttribute('color', new THREE.BufferAttribute(bokehCol, 3));
const bokehPoints = new THREE.Points(
  bokehGeo,
  new THREE.PointsMaterial({
    size: 1.85,
    map: makeGlowTexture('rgba(255,255,255,0.65)', 'rgba(255,255,255,0.12)'),
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
scene.add(bokehPoints);

// ---------- 3D Lantern Geometry ----------
const lanternPoints = [
  new THREE.Vector2(0.0, -0.78),
  new THREE.Vector2(0.46, -0.78),
  new THREE.Vector2(0.62, -0.45),
  new THREE.Vector2(0.76, 0.05),
  new THREE.Vector2(0.84, 0.45),
  new THREE.Vector2(0.78, 0.82),
  new THREE.Vector2(0.55, 1.06),
  new THREE.Vector2(0.0, 1.12),
];
const lanternBodyGeo = new THREE.LatheGeometry(lanternPoints, 24);
const rimGeo = new THREE.TorusGeometry(0.46, 0.03, 8, 24);
const flameGeo = new THREE.SphereGeometry(0.16, 12, 10);
const sparkGeo = new THREE.SphereGeometry(0.05, 6, 6);

const glowCache = {};
const paperCache = {};
function getGlowTex(colorKey) {
  if (!glowCache[colorKey]) {
    const p = COLOR_MAP[colorKey] || COLOR_MAP.amber;
    glowCache[colorKey] = makeGlowTexture(p.core, `${p.hex}62`);
  }
  return glowCache[colorKey];
}
function getPaperTex(colorKey) {
  if (!paperCache[colorKey]) {
    paperCache[colorKey] = makeLanternPaperTexture(COLOR_MAP[colorKey] || COLOR_MAP.amber);
  }
  return paperCache[colorKey];
}

// ---------- User Wish Lanterns (Zero Fake Wishes) ----------
const heroLanterns = [];
let pickableMeshes = [];

function createHeroLantern(wish, startBottom = false) {
  const group = new THREE.Group();
  const scale = 0.86 + Math.random() * 0.36;
  group.scale.setScalar(scale);

  const bodyMat = new THREE.MeshBasicMaterial({
    map: getPaperTex(wish.color),
    transparent: true,
    opacity: startBottom ? 0.28 : 0.94,
    color: startBottom ? new THREE.Color(0x555c6e) : new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });
  const body = new THREE.Mesh(lanternBodyGeo, bodyMat);
  body.userData = { wishId: wish.id };
  group.add(body);
  pickableMeshes.push(body);

  const rim = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: 0x3b1f0b }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.78;
  group.add(rim);

  const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xfffde6 }));
  flame.position.y = -0.58;
  flame.scale.setScalar(startBottom ? 0.1 : 1);
  group.add(flame);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowTex(wish.color),
      transparent: true,
      opacity: startBottom ? 0.05 : 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  halo.scale.set(4.8, 4.8, 1);
  group.add(halo);

  // Local warm point light for real-life ignition glow over nearby snow
  const palObj = COLOR_MAP[wish.color] || COLOR_MAP.amber;
  const localGlow = startBottom ? new THREE.PointLight(palObj.num, 0.2, 18, 1.5) : null;
  if (localGlow) {
    localGlow.position.set(0, -0.5, 0);
    group.add(localGlow);
  }

  const refl = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowTex(wish.color),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  refl.visible = false;
  scene.add(refl);

  const z = startBottom ? 25 : -12 + Math.random() * 30;
  const x = startBottom ? 0 : (Math.random() - 0.5) * 38;
  const y = startBottom ? -0.4 : 0 + Math.random() * 18;
  group.position.set(x, y, z);
  if (startBottom) group.scale.setScalar(scale * 1.45);
  scene.add(group);

  // Foreground match/lighter flame sprite that flies in to ignite the wick
  let matchSprite = null;
  if (startBottom) {
    matchSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowTexture('rgba(255,255,235,1)', 'rgba(255,140,30,0.85)'),
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    matchSprite.scale.set(1.6, 2.2, 1);
    matchSprite.position.set(2.4, -1.6, 0.2);
    group.add(matchSprite);
  }

  return {
    wish,
    group,
    body,
    bodyMat,
    halo,
    flame,
    refl,
    localGlow,
    matchSprite,
    ignited: !startBottom,
    targetZ: -8 + Math.random() * 20,
    baseScale: scale,
    // 3-stage cinematic close-up release: match strike -> inflate -> drift into sky
    launchAge: startBottom ? 0 : 10,
    emberTimer: 0,
    speedY: startBottom ? 0 : 0.7 + Math.random() * 0.65,
    swayAmp: 0.7 + Math.random() * 0.85,
    swaySpeed: 0.45 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.3,
  };
}

function removeHeroLantern(id) {
  const idx = heroLanterns.findIndex((l) => l.wish.id === id);
  if (idx === -1) return;
  const item = heroLanterns[idx];
  scene.remove(item.group);
  scene.remove(item.refl);
  pickableMeshes = pickableMeshes.filter((m) => m !== item.body);
  heroLanterns.splice(idx, 1);
}

wishes.forEach((w) => heroLanterns.push(createHeroLantern(w, false)));

// Subtle distant horizon ambient lanterns
const bgLanterns = [];
for (let i = 0; i < 20; i++) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowTex('amber'),
      transparent: true,
      opacity: 0.25 + Math.random() * 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const s = 0.7 + Math.random() * 1.4;
  sp.scale.set(s, s * 1.15, 1);
  sp.position.set((Math.random() - 0.5) * 115, -5 + Math.random() * 40, -64 + Math.random() * 34);
  scene.add(sp);
  bgLanterns.push({
    sprite: sp,
    speed: 0.35 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
    sway: 0.4 + Math.random() * 0.6,
  });
}

// Shooting Stars
const comets = Array.from({ length: 2 }, () => {
  const g = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(10, 3.0, -2),
  ]);
  const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.7, fog: false }));
  const reset = () => {
    line.position.set(20 + Math.random() * 60, 28 + Math.random() * 24, -88 - Math.random() * 22);
    return { vx: -40 - Math.random() * 20, vy: -12 - Math.random() * 6, life: 1.5, delay: 3 + Math.random() * 6 };
  };
  const st = reset();
  scene.add(line);
  return { line, st, reset };
});

// ---------- Real-Life Multi-Stage 3D Rockets & Crackers ----------
const rockets = [];
const flashes = [];
const fwParticles = [];

function spawnRocket(targetPos, styleIdx = null) {
  const start = new THREE.Vector3(
    targetPos.x + (Math.random() - 0.5) * 8,
    -9.2,
    targetPos.z + (Math.random() - 0.5) * 4
  );
  const head = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: starTex,
      color: 0xfff0c2,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
  );
  head.position.copy(start);
  head.scale.set(1.1, 1.1, 1);
  scene.add(head);

  const dur = 0.62 + Math.random() * 0.25;
  rockets.push({
    head,
    start,
    target: targetPos.clone(),
    elapsed: 0,
    dur,
    style: styleIdx !== null ? styleIdx : Math.floor(Math.random() * 3),
    trailTimer: 0,
  });
}

function launchFirework(worldPos, style = 0) {
  const keys = Object.keys(COLOR_MAP);
  const primaryHex = style === 0 ? '#ffd27a' : COLOR_MAP[keys[Math.floor(Math.random() * keys.length)]].hex;
  const secondaryHex = COLOR_MAP[keys[Math.floor(Math.random() * keys.length)]].hex;
  const pCol = new THREE.Color(primaryHex);
  const sCol = new THREE.Color(secondaryHex);

  // Brief white ignition flash halo
  const flash = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowTexture('rgba(255,255,255,0.95)', `${primaryHex}88`),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
  );
  flash.position.copy(worldPos);
  flash.scale.set(12, 12, 1);
  scene.add(flash);
  flashes.push({ sprite: flash, life: 0.26, maxLife: 0.26 });

  const count = style === 0 ? 78 : style === 1 ? 86 : 68;
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = style === 1 ? Math.PI * 0.5 + (Math.random() - 0.5) * 1.1 : Math.acos(2 * Math.random() - 1);
    const speed =
      style === 0
        ? 4 + Math.random() * 9.5
        : style === 1
        ? 8 + Math.random() * 6
        : 5 + Math.random() * 11;
    const useSecondary = style === 2 && i % 3 === 0;
    const col = useSecondary ? sCol : pCol;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starTex,
        color: col,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    sp.position.copy(worldPos);
    const sz = style === 0 ? 0.85 : 0.72;
    sp.scale.set(sz, sz, 1);
    scene.add(sp);
    fwParticles.push({
      sprite: sp,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.cos(phi) * speed + (style === 0 ? 1.8 : 0),
      vz: Math.sin(phi) * Math.sin(theta) * speed,
      life: style === 0 ? 1.8 + Math.random() * 0.8 : 1.15 + Math.random() * 0.55,
      maxLife: style === 0 ? 2.4 : 1.55,
      gravity: style === 0 ? 4.4 : 5.8,
      drag: style === 0 ? 0.965 : 0.975,
      crackle: style === 2 && i % 5 === 0,
    });
  }
}

function burstLanternSparks(origin, hex) {
  const color = new THREE.Color(hex);
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }));
    m.position.copy(origin);
    scene.add(m);
    fwParticles.push({
      sprite: m,
      vx: (Math.random() - 0.5) * 5.5,
      vy: 2 + Math.random() * 4,
      vz: (Math.random() - 0.5) * 3.5,
      life: 0.9 + Math.random() * 0.45,
      maxLife: 1.2,
      gravity: 2.2,
    });
  }
}

// ---------- Mouse Parallax & Click Ripples ----------
let mouseX = 0;
let mouseY = 0;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

window.addEventListener('pointermove', (e) => {
  mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
  mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
  // Subtle depth parallax on the real winter photograph
  document.body.style.setProperty('--px', `${(-mouseX * 12).toFixed(1)}px`);
  document.body.style.setProperty('--py', `${(-mouseY * 8).toFixed(1)}px`);
  ndc.set(mouseX, -mouseY);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(pickableMeshes, false);
  canvas.style.cursor = hits.length > 0 ? 'pointer' : 'crosshair';
});

canvas.addEventListener('click', (e) => {
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);

  // Check lantern click
  const hits = raycaster.intersectObjects(pickableMeshes, false);
  if (hits.length > 0) {
    const id = hits[0].object.userData.wishId;
    if (id) {
      openWishModal(id);
      return;
    }
  }

  // Launch real 3D rocket cracker rising from snow horizon to click point
  const target = new THREE.Vector3();
  raycaster.ray.at(58, target);
  target.y = Math.max(4, Math.min(28, target.y));
  spawnRocket(target);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Main Loop ----------
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  // Update aurora GLSL uniform
  auroraUniforms.uTime.value = elapsed;

  camera.position.x += (mouseX * 4.8 - camera.position.x) * 0.032;
  camera.position.y += (7.2 - mouseY * 2.0 - camera.position.y) * 0.032;
  camera.lookAt(0, 5.4, -18);

  stars.rotation.y += dt * 0.004;

  // Falling winter snow
  const sp = snowGeo.attributes.position.array;
  for (let i = 0; i < snowCount; i++) {
    sp[i * 3 + 1] -= snowSpeeds[i] * dt;
    sp[i * 3] += Math.sin(elapsed * 0.6 + snowPhases[i]) * 0.9 * dt;
    if (sp[i * 3 + 1] < -10.5) {
      sp[i * 3 + 1] = 42 + Math.random() * 8;
      sp[i * 3] = (Math.random() - 0.5) * 110;
    }
  }
  snowGeo.attributes.position.needsUpdate = true;

  // Gentle drifting atmospheric bokeh & diamond dust
  const bp = bokehGeo.attributes.position.array;
  for (let i = 0; i < bokehCount; i++) {
    bp[i * 3 + 1] += Math.sin(elapsed * bokehSpeeds[i] + bokehPhases[i]) * 0.45 * dt;
    bp[i * 3] += Math.cos(elapsed * 0.25 + bokehPhases[i]) * 0.35 * dt;
  }
  bokehGeo.attributes.position.needsUpdate = true;

  // Hero Wish Lanterns
  // Hero Wish Lanterns (with 3-stage real human ignition -> inflate -> release)
  const warmColor = new THREE.Color(0xffffff);
  const coldColor = new THREE.Color(0x555c6e);

  heroLanterns.forEach((l) => {
    const flick = 0.92 + Math.sin(elapsed * 7.5 + l.phase) * 0.08;

    if (l.launchAge < 3.0) {
      l.launchAge += dt;

      if (l.launchAge < 0.75) {
        // Stage 0: Match/lighter flame glides right into the bottom bamboo wick
        const mp = l.launchAge / 0.75;
        const me = 1 - Math.pow(1 - mp, 2);
        if (l.matchSprite) {
          l.matchSprite.position.set(2.4 * (1 - me), -1.6 + me * 0.95, 0.25);
          l.matchSprite.scale.set(1.5 * flick, 2.1 * flick, 1);
          l.matchSprite.material.opacity = 1;
        }
        l.bodyMat.color.copy(coldColor);
        l.bodyMat.opacity = 0.52;
        l.group.rotation.z = Math.sin(elapsed * 10 + l.phase) * 0.04;
      } else if (l.launchAge < 1.9) {
        // Stage 1: Ignition spark flash! Flame blooms inside & warms the whole lantern
        if (!l.ignited) {
          l.ignited = true;
          const wickWorld = l.group.position.clone().add(new THREE.Vector3(0, -0.8 * l.baseScale, 0));
          burstLanternSparks(wickWorld, '#ffe49e');
          const flash = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: makeGlowTexture('rgba(255,255,235,0.95)', 'rgba(255,170,60,0.65)'),
              transparent: true,
              opacity: 0.95,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            })
          );
          flash.position.copy(wickWorld);
          flash.scale.set(5.5, 5.5, 1);
          scene.add(flash);
          flashes.push({ sprite: flash, life: 0.35, maxLife: 0.35 });
        }
        if (l.matchSprite) {
          l.matchSprite.material.opacity = Math.max(0, l.matchSprite.material.opacity - dt * 3.2);
          l.matchSprite.position.y -= dt * 1.4;
        }
        const p = (l.launchAge - 0.75) / 1.15;
        const ease = p * p * (3 - 2 * p);
        l.bodyMat.color.lerpColors(coldColor, warmColor, ease);
        l.bodyMat.opacity = 0.52 + ease * 0.44;
        l.flame.scale.setScalar((0.35 + ease * 1.25) * flick);
        l.halo.material.opacity = 0.1 + ease * 0.78;
        l.halo.scale.set((2.6 + ease * 3.4) * flick, (2.6 + ease * 3.4) * flick, 1);
        l.group.scale.setScalar(l.baseScale * (1.42 + ease * 0.22));
        if (l.localGlow) l.localGlow.intensity = ease * 6.0 * flick;
        l.group.rotation.z = Math.sin(elapsed * 8 + l.phase) * 0.06;
      } else {
        // Stage 2: Swells with hot air, lets go & gracefully floats upward into the night sky
        if (l.matchSprite) {
          l.group.remove(l.matchSprite);
          l.matchSprite.material?.dispose();
          l.matchSprite = null;
        }
        const p = (l.launchAge - 1.9) / 1.1;
        l.bodyMat.color.copy(warmColor);
        l.bodyMat.opacity = 0.96;
        l.flame.scale.setScalar(1.25 * flick);
        l.halo.material.opacity = 0.85;
        l.halo.scale.set(5.6 * flick, 5.6 * flick, 1);
        l.group.scale.setScalar(l.baseScale * (1.64 - p * 0.44));
        if (l.localGlow) l.localGlow.intensity = (5.5 - p * 3.0) * flick;
        l.group.position.y += (0.8 + p * 2.2) * dt;
        l.group.position.z += (l.targetZ - l.group.position.z) * dt * 0.85;
        l.group.rotation.z = Math.sin(elapsed * 4.5 + l.phase) * 0.08;
      }

      // Emit bright trailing ignition embers from the bottom bamboo rim
      l.emberTimer -= dt;
      if (l.launchAge >= 0.7 && l.emberTimer <= 0) {
        l.emberTimer = 0.055;
        const spOrigin = l.group.position.clone().add(new THREE.Vector3(0, -0.8 * l.baseScale, 0));
        const sparkColor = (COLOR_MAP[l.wish.color] || COLOR_MAP.amber).num;
        const spark = new THREE.Mesh(
          sparkGeo,
          new THREE.MeshBasicMaterial({ color: sparkColor, transparent: true, opacity: 1 })
        );
        spark.position.copy(spOrigin);
        scene.add(spark);
        fwParticles.push({
          sprite: spark,
          vx: (Math.random() - 0.5) * 2.2,
          vy: -0.9 - Math.random() * 1.1,
          vz: (Math.random() - 0.5) * 1.8,
          life: 0.65 + Math.random() * 0.35,
          maxLife: 1.0,
          gravity: 1.6,
          drag: 0.96,
        });
      }

      l.refl.position.set(l.group.position.x, -9.85, l.group.position.z);
      l.refl.material.opacity = 0.28 * (l.launchAge / 3.0) * flick;
      return;
    }

    // Stage 3: Smooth natural release & ascent into the winter sky
    if (l.localGlow && l.localGlow.intensity > 0) {
      l.localGlow.intensity = Math.max(0, l.localGlow.intensity - dt * 1.5);
    }
    l.group.scale.lerp(new THREE.Vector3(l.baseScale, l.baseScale, l.baseScale), dt * 2.5);
    l.speedY += (0.95 - l.speedY) * dt * 0.65;

    l.group.position.y += l.speedY * dt;
    l.group.position.x += Math.sin(elapsed * l.swaySpeed + l.phase) * l.swayAmp * dt;
    l.group.rotation.y += l.rotSpeed * dt;
    l.group.rotation.z = Math.sin(elapsed * l.swaySpeed + l.phase) * 0.065;

    l.flame.scale.setScalar(flick);
    l.halo.scale.set(4.8 * flick, 4.8 * flick, 1);

    if (l.group.position.y > 32) {
      l.group.position.y = -7.5;
      l.group.position.x = (Math.random() - 0.5) * 40;
    }

    l.refl.position.set(l.group.position.x, -9.85, l.group.position.z);
    l.refl.material.opacity = Math.max(0.04, 0.18 - (l.group.position.y + 7) * 0.008) * flick;
  });

  bgLanterns.forEach((b) => {
    b.sprite.position.y += b.speed * dt;
    b.sprite.position.x += Math.sin(elapsed * 0.45 + b.phase) * b.sway * dt;
    if (b.sprite.position.y > 40) {
      b.sprite.position.y = -7;
      b.sprite.position.x = (Math.random() - 0.5) * 115;
    }
  });

  comets.forEach((cm) => {
    if (cm.st.delay > 0) {
      cm.st.delay -= dt;
      cm.line.visible = false;
      return;
    }
    cm.line.visible = true;
    cm.line.position.x += cm.st.vx * dt;
    cm.line.position.y += cm.st.vy * dt;
    cm.st.life -= dt;
    if (cm.st.life <= 0) cm.st = cm.reset();
  });

  // Update ascending rockets & leave golden spark trails
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.elapsed += dt;
    const t = Math.min(1, r.elapsed / r.dur);
    const ease = 1 - Math.pow(1 - t, 2.2);
    r.head.position.lerpVectors(r.start, r.target, ease);
    r.head.position.x += Math.sin(t * 14 + i) * 0.12;

    r.trailTimer -= dt;
    if (r.trailTimer <= 0) {
      r.trailTimer = 0.025;
      const tail = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: starTex,
          color: 0xffd28a,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        })
      );
      tail.position.copy(r.head.position);
      tail.scale.set(0.42, 0.42, 1);
      scene.add(tail);
      fwParticles.push({
        sprite: tail,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -1.8 - Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 0.8,
        life: 0.38,
        maxLife: 0.38,
        gravity: 3.0,
        drag: 0.95,
      });
    }

    if (t >= 1) {
      scene.remove(r.head);
      r.head.material?.dispose();
      launchFirework(r.target, r.style);
      rockets.splice(i, 1);
    }
  }

  // Update ignition flash halos
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i];
    f.life -= dt;
    if (f.life <= 0) {
      scene.remove(f.sprite);
      f.sprite.material?.dispose();
      flashes.splice(i, 1);
      continue;
    }
    const a = f.life / f.maxLife;
    f.sprite.material.opacity = a;
    const sc = 12 + (1 - a) * 14;
    f.sprite.scale.set(sc, sc, 1);
  }

  for (let i = fwParticles.length - 1; i >= 0; i--) {
    const p = fwParticles[i];
    const drag = p.drag || 0.98;
    p.vy -= p.gravity * dt;
    p.vx *= drag;
    p.vz *= drag;
    p.sprite.position.x += p.vx * dt;
    p.sprite.position.y += p.vy * dt;
    p.sprite.position.z += p.vz * dt;
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.sprite);
      p.sprite.material?.dispose();
      fwParticles.splice(i, 1);
      continue;
    }
    const flicker = p.crackle && Math.random() < 0.25 ? 0.25 : 1.0;
    p.sprite.material.opacity = Math.max(0, (p.life / p.maxLife) * flicker);
  }

  renderer.render(scene, camera);
}
animate();

// ---------- Countdown & Automatic Midnight Happy New Year 2027 Celebration ----------
const nyOverlay = document.getElementById('nyOverlay');
const nyCelebrateBtn = document.getElementById('nyCelebrateBtn');
const nyCloseBtn = document.getElementById('nyCloseBtn');
let midnightTriggered = false;

function launchGrandFinale() {
  for (let i = 0; i < 12; i++) {
    setTimeout(() => {
      spawnRocket(
        new THREE.Vector3((Math.random() - 0.5) * 48, 11 + Math.random() * 15, -16 - Math.random() * 24),
        i % 3
      );
    }, i * 280);
  }
}

function triggerNewYearGreeting() {
  if (nyOverlay) nyOverlay.classList.remove('hidden');
  launchGrandFinale();
  showToast('Happy New Year 2027!');
}

nyCelebrateBtn?.addEventListener('click', launchGrandFinale);
nyCloseBtn?.addEventListener('click', () => nyOverlay?.classList.add('hidden'));
nyOverlay?.addEventListener('click', (e) => {
  if (e.target === nyOverlay) nyOverlay.classList.add('hidden');
});

function updateCountdown() {
  const target = new Date('2027-01-01T00:00:00').getTime();
  const diff = target - Date.now();
  const el = document.getElementById('countdown');
  if (diff <= 0) {
    if (!el.classList.contains('celebrating')) {
      el.classList.add('celebrating');
      el.textContent = 'HAPPY NEW YEAR 2027';
      el.style.cursor = 'pointer';
      el.title = 'Click to replay New Year greeting & fireworks';
      el.addEventListener('click', triggerNewYearGreeting);
    }
    if (!midnightTriggered) {
      midnightTriggered = true;
      triggerNewYearGreeting();
    }
    return;
  }
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  document.getElementById('cdDays').textContent = String(d).padStart(2, '0');
  document.getElementById('cdHours').textContent = String(h).padStart(2, '0');
  document.getElementById('cdMins').textContent = String(m).padStart(2, '0');
  document.getElementById('cdSecs').textContent = String(s).padStart(2, '0');
}
updateCountdown();
setInterval(updateCountdown, 1000);

// Optional instant celebration preview via http://localhost:5180/?preview=2027
const isNyPreview = new URLSearchParams(window.location.search).get('preview') === '2027';
if (isNyPreview) {
  setTimeout(() => {
    midnightTriggered = true;
    document.getElementById('loaderOverlay')?.classList.add('is-hidden');
    triggerNewYearGreeting();
  }, 250);
}

// ---------- UI Helpers ----------
const wishCountEl = document.getElementById('wishCount');
const clearAllBtn = document.getElementById('clearAllBtn');
const toastEl = document.getElementById('toast');
let toastTimer;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

function renderWishCountAndDrawer() {
  wishCountEl.textContent = String(wishes.length);
  const list = document.getElementById('drawerList');
  list.innerHTML = '';

  if (wishes.length === 0) {
    clearAllBtn.classList.add('hidden');
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'The winter sky is quiet. Release your first wish to send a lantern upward.';
    list.appendChild(empty);
    return;
  }

  clearAllBtn.classList.remove('hidden');
  [...wishes].reverse().forEach((w) => {
    const item = document.createElement('div');
    item.className = 'drawer-item';
    const pal = COLOR_MAP[w.color] || COLOR_MAP.amber;
    item.style.borderLeft = `2px solid ${pal.hex}`;
    const msg = document.createElement('div');
    msg.className = 'drawer-item-msg';
    msg.textContent = w.message;
    const meta = document.createElement('div');
    meta.className = 'drawer-item-meta';
    const author = document.createElement('span');
    author.textContent = w.author || 'Anonymous';
    const hearts = document.createElement('span');
    hearts.textContent = `${w.blessings} ${w.blessings === 1 ? 'blessing' : 'blessings'}`;
    meta.append(author, hearts);
    item.append(msg, meta);
    item.addEventListener('click', () => {
      document.getElementById('wishDrawer').classList.add('hidden');
      openWishModal(w.id);
    });
    list.appendChild(item);
  });
}
renderWishCountAndDrawer();

const composerEl = document.querySelector('.composer');
function syncAccentGlow(colorKey) {
  const pal = COLOR_MAP[colorKey] || COLOR_MAP.amber;
  if (composerEl) composerEl.style.setProperty('--accent-glow', `${pal.hex}38`);
}
syncAccentGlow(selectedColor);

document.querySelectorAll('.swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.swatch').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedColor = btn.dataset.color;
    syncAccentGlow(selectedColor);
  });
});

document.getElementById('wishForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const wishInput = document.getElementById('wishInput');
  const nameInput = document.getElementById('nameInput');
  const message = wishInput.value.trim();
  if (!message) return;

  // Safely release lantern using selected color swatch
  const colorKey = COLOR_MAP[selectedColor] ? selectedColor : 'amber';
  const newWish = {
    id: `wish-${Date.now()}`,
    message,
    author: nameInput.value.trim() || 'Anonymous',
    color: colorKey,
    blessings: 1,
    createdAt: Date.now(),
  };

  wishes.push(newWish);
  saveWishes();
  const hl = createHeroLantern(newWish, true);
  heroLanterns.push(hl);
  burstLanternSparks(hl.group.position, COLOR_MAP[colorKey].hex);
  wishInput.value = '';
  renderWishCountAndDrawer();
  showToast('Lighting your lantern… watch it warm & lift into the sky.');
});

const modalBackdrop = document.getElementById('wishModalBackdrop');
function openWishModal(id) {
  const wish = wishes.find((w) => w.id === id);
  if (!wish) return;
  activeWishId = id;
  const pal = COLOR_MAP[wish.color] || COLOR_MAP.amber;
  const dot = document.getElementById('cardDot');
  dot.style.background = pal.hex;
  dot.style.boxShadow = `0 0 28px ${pal.hex}`;
  document.getElementById('cardMessage').textContent = `“${wish.message}”`;
  document.getElementById('cardAuthor').textContent = wish.author || 'Anonymous';
  document.getElementById('cardTime').textContent = new Date(wish.createdAt).toLocaleDateString();
  document.getElementById('cardBlessCount').textContent = String(wish.blessings);
  modalBackdrop.classList.remove('hidden');
}

document.getElementById('closeWishModal').addEventListener('click', () => modalBackdrop.classList.add('hidden'));
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) modalBackdrop.classList.add('hidden');
});

document.getElementById('blessBtn').addEventListener('click', () => {
  const wish = wishes.find((w) => w.id === activeWishId);
  if (!wish) return;
  wish.blessings += 1;
  saveWishes();
  document.getElementById('cardBlessCount').textContent = String(wish.blessings);
  renderWishCountAndDrawer();
});

const copyWishBtn = document.getElementById('copyWishBtn');
const copyWishLabel = document.getElementById('copyWishLabel');
copyWishBtn?.addEventListener('click', async () => {
  const wish = wishes.find((w) => w.id === activeWishId);
  if (!wish) return;
  const text = `“${wish.message}” — ${wish.author || 'Anonymous'} · Sky Wish 2027`;
  try {
    await navigator.clipboard.writeText(text);
    if (copyWishLabel) copyWishLabel.textContent = 'Copied';
    setTimeout(() => {
      if (copyWishLabel) copyWishLabel.textContent = 'Copy';
    }, 1600);
  } catch {
    showToast('Could not copy wish text.');
  }
});

// Keyboard shortcuts: Escape closes overlays, Space launches a rocket firework
window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName?.toLowerCase();
  if (e.key === 'Escape') {
    modalBackdrop.classList.add('hidden');
    drawer.classList.add('hidden');
    nyOverlay?.classList.add('hidden');
    return;
  }
  if (e.code === 'Space' && tag !== 'input' && tag !== 'textarea' && tag !== 'button') {
    e.preventDefault();
    spawnRocket(new THREE.Vector3((Math.random() - 0.5) * 40, 12 + Math.random() * 14, -18 - Math.random() * 20));
  }
});

document.getElementById('deleteWishBtn').addEventListener('click', () => {
  if (!activeWishId) return;
  removeHeroLantern(activeWishId);
  wishes = wishes.filter((w) => w.id !== activeWishId);
  saveWishes();
  activeWishId = null;
  modalBackdrop.classList.add('hidden');
  renderWishCountAndDrawer();
  showToast('Wish removed from your sky.');
});

clearAllBtn.addEventListener('click', () => {
  [...heroLanterns].forEach((l) => removeHeroLantern(l.wish.id));
  wishes = [];
  saveWishes();
  renderWishCountAndDrawer();
  showToast('Cleared all wishes.');
});

const drawer = document.getElementById('wishDrawer');
document.getElementById('drawerToggleBtn').addEventListener('click', () => drawer.classList.toggle('hidden'));
document.getElementById('closeDrawerBtn').addEventListener('click', () => drawer.classList.add('hidden'));

document.getElementById('fireworkShowBtn').addEventListener('click', () => {
  for (let i = 0; i < 7; i++) {
    setTimeout(() => {
      spawnRocket(
        new THREE.Vector3((Math.random() - 0.5) * 44, 12 + Math.random() * 14, -18 - Math.random() * 24),
        i % 3
      );
    }, i * 340);
  }
});

// ---------- Aesthetic Loading & Time-Aware Greeting ----------
(function initLoader() {
  const overlay = document.getElementById('loaderOverlay');
  const greetingEl = document.getElementById('loaderGreeting');
  const fillEl = document.getElementById('loaderFill');
  const statusEl = document.getElementById('loaderStatus');
  const enterBtn = document.getElementById('loaderEnterBtn');
  if (!overlay) return;
  if (isNyPreview) {
    overlay.classList.add('is-hidden');
    return;
  }

  const hour = new Date().getHours();
  const greeting =
    hour < 5
      ? 'Quiet Midnight, Welcome'
      : hour < 12
      ? 'Good Morning, Welcome'
      : hour < 17
      ? 'Good Afternoon, Welcome'
      : 'Good Evening, Welcome';
  if (greetingEl) greetingEl.textContent = greeting;

  const steps = [
    { pct: 28, text: 'Gathering starlight…' },
    { pct: 62, text: 'Kindling the winter bonfire…' },
    { pct: 90, text: 'Preparing your lanterns for 2027…' },
    { pct: 100, text: 'Happy New Year 2027' },
  ];

  // Aesthetic cracker bursts behind the frosted greeting card
  const lCanvas = document.getElementById('loaderCanvas');
  const lCtx = lCanvas ? lCanvas.getContext('2d') : null;
  let lW = 0;
  let lH = 0;
  const lParticles = [];
  const lRockets = [];
  let lRaf = 0;
  const lPalette = ['#ffd27a', '#fb7185', '#7cc4f2', '#fff4d6', '#c084fc'];

  const sizeLoaderCanvas = () => {
    if (!lCanvas || !lCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    lW = window.innerWidth;
    lH = window.innerHeight;
    lCanvas.width = lW * dpr;
    lCanvas.height = lH * dpr;
    lCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  sizeLoaderCanvas();
  window.addEventListener('resize', sizeLoaderCanvas);

  const launchLoaderCracker = () => {
    if (!lCanvas) return;
    const tx = lW * (0.14 + Math.random() * 0.72);
    const ty = lH * (0.16 + Math.random() * 0.36);
    const color = lPalette[Math.floor(Math.random() * lPalette.length)];
    lRockets.push({
      x: tx + (Math.random() - 0.5) * 90,
      y: lH + 10,
      tx,
      ty,
      color,
      t: 0,
      dur: 0.52 + Math.random() * 0.2,
    });
  };

  const burstLoaderCracker = (x, y, color) => {
    const count = 42 + Math.floor(Math.random() * 18);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
      const sp = 55 + Math.random() * 135;
      lParticles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0.9 + Math.random() * 0.55,
        maxLife: 1.35,
        size: 1.4 + Math.random() * 2.0,
        color,
      });
    }
  };

  let lastLT = performance.now();
  const renderLoaderFx = (now) => {
    if (closed || !lCtx) return;
    const dt = Math.min((now - lastLT) / 1000, 0.05);
    lastLT = now;
    lCtx.clearRect(0, 0, lW, lH);

    for (let i = lRockets.length - 1; i >= 0; i--) {
      const r = lRockets[i];
      r.t += dt;
      const p = Math.min(1, r.t / r.dur);
      const ease = 1 - Math.pow(1 - p, 2);
      const cx = r.x + (r.tx - r.x) * ease;
      const cy = r.y + (r.ty - r.y) * ease;

      lCtx.strokeStyle = 'rgba(255, 224, 150, 0.72)';
      lCtx.lineWidth = 2;
      lCtx.beginPath();
      lCtx.moveTo(cx, cy);
      lCtx.lineTo(cx - (r.tx - r.x) * 0.08, cy + 28);
      lCtx.stroke();

      lCtx.fillStyle = '#fff9e6';
      lCtx.beginPath();
      lCtx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      lCtx.fill();

      if (p >= 1) {
        burstLoaderCracker(r.tx, r.ty, r.color);
        lRockets.splice(i, 1);
      }
    }

    for (let i = lParticles.length - 1; i >= 0; i--) {
      const pt = lParticles[i];
      pt.vy += 88 * dt;
      pt.vx *= 0.975;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        lParticles.splice(i, 1);
        continue;
      }
      const a = Math.max(0, pt.life / pt.maxLife);
      lCtx.globalAlpha = a;
      lCtx.fillStyle = pt.color;
      lCtx.shadowBlur = 10;
      lCtx.shadowColor = pt.color;
      lCtx.beginPath();
      lCtx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      lCtx.fill();
    }
    lCtx.globalAlpha = 1;
    lCtx.shadowBlur = 0;
    lRaf = requestAnimationFrame(renderLoaderFx);
  };

  let closed = false;
  const dismiss = () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(lRaf);
    window.removeEventListener('resize', sizeLoaderCanvas);
    overlay.classList.add('is-hidden');
  };

  lRaf = requestAnimationFrame(renderLoaderFx);
  launchLoaderCracker();
  setTimeout(launchLoaderCracker, 260);

  let idx = 0;
  const stepTimer = setInterval(() => {
    if (closed) {
      clearInterval(stepTimer);
      return;
    }
    const s = steps[idx];
    if (s) {
      if (fillEl) fillEl.style.width = `${s.pct}%`;
      if (statusEl) statusEl.textContent = s.text;
      launchLoaderCracker();
      if (s.pct === 100) setTimeout(launchLoaderCracker, 180);
      idx += 1;
    } else {
      clearInterval(stepTimer);
      setTimeout(dismiss, 520);
    }
  }, 540);

  enterBtn?.addEventListener('click', dismiss);
})();

// ---------- Real Water Behavior on Liquid Glass UI ----------
const waterUiSelector = '.brand, .countdown, .ghost-btn, .composer, .release-btn, .wish-card';
document.querySelectorAll(waterUiSelector).forEach((el) => {
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
    el.style.setProperty('--m-alpha', '1');
  });
  el.addEventListener('pointerleave', () => {
    el.style.setProperty('--m-alpha', '0');
  });
  el.addEventListener('pointerdown', (e) => {
    const r = el.getBoundingClientRect();
    const ring = document.createElement('span');
    ring.className = 'ui-ripple-ring';
    ring.style.left = `${e.clientX - r.left}px`;
    ring.style.top = `${e.clientY - r.top}px`;
    el.appendChild(ring);
    setTimeout(() => ring.remove(), 750);
  });
});
