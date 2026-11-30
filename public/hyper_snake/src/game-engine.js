// ==========================================
// CONFIGURATION & STATE
// ==========================================

const softLimitSaveBytes = 500 * 1024;
const hardLimitSaveBytes = 3 * 1024 * 1024;
const maxSaveBytes = 4096;
const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
const gridSize = 21;
const halfGrid = Math.floor(gridSize / 2);
const totalCells = gridSize * gridSize;
const limitCoord = halfGrid + 1;
const particlePoolSize = 64;
const snakeInitialPoolSize = 128;
const foodPoolPerType = 4;
const obstaclePoolSize = 16;
const occupancyGrid = new Uint8Array(totalCells);
const effectKeys = ['doubleScore', 'magnet', 'phase'];
const modeKeys = ['classic', 'portal', 'rush'];
const allFoodTypeKeys = ['apple', 'gold', 'magnet', 'phase'];
const specialFoodTypes = ['gold', 'magnet', 'phase'];
const audioUnlockEvents = ['pointerdown', 'touchstart', 'mousedown', 'click', 'keydown'];
const defaultLanguage = 'en';
const supportedLanguages = ['en'];
const touchHoldBoostDelayMs = 200;
const scratchDir = { x: 0, z: 0 };
const scratchStepOutcome = { fatal: false, reason: '', nextX: 0, nextZ: 0 };
const scratchAltStepOutcome = { fatal: false, reason: '', nextX: 0, nextZ: 0 };

const snakeAppearance = {
  head: 0x39ff14,
  bodyA: 0x39ff14,
  bodyB: 0x00ff66,
  tail: 0x00e65c,
  emissive: 0x00ff66,
  emissiveIntensity: 0.35
};

const cameraModes = [
  { id: 'iso', label: 'Iso 3D' },
  { id: 'chase', label: 'Chase 3D' },
  { id: 'top', label: 'Top 3D' }
];

const foodTypes = {
  apple: { color: 0xf43f5e, emissive: 0xe11d48, points: 10, grow: 1, label: '+10' },
  gold: { color: 0xfbbf24, emissive: 0xd97706, points: 50, grow: 2, label: '2X SCORE!', duration: 8, effect: 'doubleScore' },
  magnet: { color: 0xef4444, emissive: 0xb91c1c, points: 25, grow: 1, label: 'MAGNET!', duration: 8, effect: 'magnet' },
  phase: { color: 0xc084fc, emissive: 0x6366f1, points: 25, grow: 1, label: 'PHASE GHOST!', duration: 6, effect: 'phase' }
};

const hardwareProfile = (() => {
  let isSoftwareGl = false;
  let isLowEndGpu = false;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      isSoftwareGl = true;
    } else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      isLowEndGpu = isSoftwareGl || /Mali-4|Mali-T|Adreno \(TM\) [345]|PowerVR|Vivante|VideoCore/i.test(gpu);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch (_) {
    isSoftwareGl = true;
  }
  const isMobile = ('ontouchstart' in window) || window.innerWidth <= 900;
  return {
    isSoftwareGl,
    isMobile,
    defaultLowPerf: isSoftwareGl || isLowEndGpu
  };
})();

const gameState = {
  status: 'MENU',
  language: defaultLanguage,
  mode: 'classic',
  cameraIndex: 0,
  isLowPerfActive: hardwareProfile.defaultLowPerf,
  score: 0,
  bestScore: 0,
  combo: 1,
  comboTimer: 0,
  level: 1,
  boostEnergy: 100,
  isBoosting: false,
  activeEffects: {
    doubleScore: 0,
    magnet: 0,
    phase: 0
  },
  snake: [],
  prevSnake: [],
  dir: { x: 0, z: -1 },
  nextDirection: null,
  inputQueue: [],
  moveProgress: 0,
  baseStepInterval: 0.145,
  coyoteActive: false,
  coyoteTimer: 0,
  coyoteDuration: 0.135,
  coyoteReason: '',
  foods: [],
  obstacles: []
};

let swipeStartX = null;
let swipeStartY = null;
let swipeTurnCount = 0;
let lastSwipeAngle = null;
let touchBoostTimerId = null;
let particleRingCursor = 0;
let lastFrameTime = performance.now();
let boostTrailTimer = 0;
let isGameInitialized = false;
let lastBoostPercent = -1;
let lastPowerupSignature = '';
let activeRafId = null;
let softwareTimerId = null;
let isSdkLifecyclePaused = false;
let isCloudDataLoaded = false;

const dom = {
  canvas: document.getElementById('game-canvas'),
  floatingCallouts: document.getElementById('score-popups'),
  hudScore: document.getElementById('score-display'),
  hudBest: document.getElementById('best-score-display'),
  hudLength: document.getElementById('length-display'),
  hudLevel: document.getElementById('level-display'),
  comboBadge: document.getElementById('combo-badge'),
  hudCombo: document.getElementById('combo-text'),
  hudBoostBar: document.getElementById('boost-bar'),
  powerupHud: document.getElementById('powerup-timers'),
  labelCamera: document.getElementById('camera-label'),
  iconSoundOn: document.getElementById('sound-on-icon'),
  iconSoundOff: document.getElementById('sound-off-icon'),
  labelSoundState: document.getElementById('sound-label'),
  labelBgm: document.getElementById('music-label'),
  iconBgm: document.getElementById('music-icon'),
  iconBgmOff: document.getElementById('music-off-icon'),
  modalMenu: document.getElementById('main-menu-modal'),
  modalPause: document.getElementById('pause-modal'),
  modalGameover: document.getElementById('game-over-modal'),
  gameoverReason: document.getElementById('game-over-reason'),
  goScore: document.getElementById('final-score'),
  goBest: document.getElementById('final-best'),
  goLength: document.getElementById('final-length'),
  btnStartGame: document.getElementById('play-btn'),
  btnPause: document.getElementById('pause-btn'),
  btnResume: document.getElementById('resume-btn'),
  btnRestartPause: document.getElementById('restart-btn'),
  btnMenuPause: document.getElementById('pause-menu-btn'),
  btnPlayAgain: document.getElementById('play-again-btn'),
  btnGoMenu: document.getElementById('game-over-menu-btn'),
  btnRewardedAd: document.getElementById('rewarded-ad-btn'),
  btnCamera: document.getElementById('camera-btn'),
  btnMute: document.getElementById('sound-btn'),
  btnBgm: document.getElementById('music-btn'),
  modeBtns: Array.from(document.querySelectorAll('.mode-btn'))
};

// ==========================================
// THREE.JS SETUP & ASSETS
// ==========================================

const canvas = dom.canvas;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !gameState.isLowPerfActive && !hardwareProfile.isMobile,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070913);
scene.fog = new THREE.FogExp2(0x070913, 0.018);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 160);
const currentCamPos = new THREE.Vector3(0, 26, 22);
const currentCamLook = new THREE.Vector3(0, 0, 0);
const targetCamPos = new THREE.Vector3();
const targetCamLook = new THREE.Vector3();

const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.78);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xe2e8f0, 0.95);
dirLight.position.set(14, 28, 16);
dirLight.shadow.mapSize.width = 512;
dirLight.shadow.mapSize.height = 512;
dirLight.shadow.camera.near = 5;
dirLight.shadow.camera.far = 65;
const shadowBounds = 14;
dirLight.shadow.camera.left = -shadowBounds;
dirLight.shadow.camera.right = shadowBounds;
dirLight.shadow.camera.top = shadowBounds;
dirLight.shadow.camera.bottom = -shadowBounds;
scene.add(dirLight);

const headPointLight = new THREE.PointLight(0x22d3ee, 1.35, 11);
headPointLight.position.set(0, 2, 0);
scene.add(headPointLight);

function applyPerformanceTier() {
  const lowPerf = hardwareProfile.defaultLowPerf;
  gameState.isLowPerfActive = lowPerf;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const enableShadows = !lowPerf && !hardwareProfile.isSoftwareGl;
  renderer.shadowMap.enabled = enableShadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  dirLight.castShadow = enableShadows;
  headPointLight.visible = !lowPerf;

  document.body.classList.toggle('low-perf', lowPerf);
}

function createGridTexture(cellDark, cellLight, gridLineColor) {
  const texCanvas = document.createElement('canvas');
  texCanvas.width = 256;
  texCanvas.height = 256;
  const ctx = texCanvas.getContext('2d');
  ctx.fillStyle = cellDark;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = cellLight;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  ctx.strokeStyle = gridLineColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeRect(128, 0, 128, 256);
  ctx.strokeRect(0, 128, 256, 128);

  const tex = new THREE.CanvasTexture(texCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(gridSize / 2, gridSize / 2);
  return tex;
}

const arenaTextures = {
  classic: createGridTexture('#081226', '#0c1b38', 'rgba(34, 211, 238, 0.34)'),
  portal: createGridTexture('#100926', '#180e38', 'rgba(192, 132, 252, 0.34)'),
  rush: createGridTexture('#1c0b07', '#29110a', 'rgba(249, 115, 22, 0.42)')
};

const arenaGroup = new THREE.Group();
scene.add(arenaGroup);

const floorGeo = new THREE.PlaneGeometry(gridSize, gridSize);
const floorMat = new THREE.MeshStandardMaterial({
  map: arenaTextures.classic,
  roughness: 0.78,
  metalness: 0.15
});
const floorMesh = new THREE.Mesh(floorGeo, floorMat);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.receiveShadow = true;
arenaGroup.add(floorMesh);

const borderGroup = new THREE.Group();
arenaGroup.add(borderGroup);
const borderLongGeo = new THREE.BoxGeometry(gridSize + 2, 1, 0.85);
const borderSideGeo = new THREE.BoxGeometry(0.85, 1, gridSize);
const borderMat = new THREE.MeshStandardMaterial({
  color: 0x0ea5e9,
  emissive: 0x0284c7,
  emissiveIntensity: 0.5,
  roughness: 0.3,
  metalness: 0.6
});

const northWall = new THREE.Mesh(borderLongGeo, borderMat);
const southWall = new THREE.Mesh(borderLongGeo, borderMat);
const westWall = new THREE.Mesh(borderSideGeo, borderMat);
const eastWall = new THREE.Mesh(borderSideGeo, borderMat);
borderGroup.add(northWall, southWall, westWall, eastWall);

function rebuildArenaBorders() {
  const mode = gameState.mode;
  const targetTex = arenaTextures[mode] || arenaTextures.classic;
  if (floorMat.map !== targetTex) {
    floorMat.map = targetTex;
    floorMat.needsUpdate = true;
  }

  let height = 0.9;
  if (mode === 'portal') {
    height = 0.28;
    borderMat.color.setHex(0xc084fc);
    borderMat.emissive.setHex(0x7e22ce);
    borderMat.emissiveIntensity = 0.85;
    borderMat.transparent = true;
    borderMat.opacity = 0.75;
  } else if (mode === 'rush') {
    height = 0.95;
    borderMat.color.setHex(0xf97316);
    borderMat.emissive.setHex(0xdc2626);
    borderMat.emissiveIntensity = 0.62;
    borderMat.transparent = false;
    borderMat.opacity = 1.0;
  } else {
    height = 0.9;
    borderMat.color.setHex(0x0ea5e9);
    borderMat.emissive.setHex(0x0284c7);
    borderMat.emissiveIntensity = 0.5;
    borderMat.transparent = false;
    borderMat.opacity = 1.0;
  }

  northWall.scale.y = height;
  northWall.position.set(0, height / 2, -limitCoord);
  southWall.scale.y = height;
  southWall.position.set(0, height / 2, limitCoord);
  westWall.scale.y = height;
  westWall.position.set(-limitCoord, height / 2, 0);
  eastWall.scale.y = height;
  eastWall.position.set(limitCoord, height / 2, 0);
}

const starGeo = new THREE.BufferGeometry();
const starCount = 96;
const starPositions = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  starPositions[i * 3] = (Math.random() - 0.5) * 70;
  starPositions[i * 3 + 1] = Math.random() * 14 - 4;
  starPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
const starMat = new THREE.PointsMaterial({
  color: 0x38bdf8,
  size: 2.0,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0.5
});
const starField = new THREE.Points(starGeo, starMat);
scene.add(starField);

const snakeGroup = new THREE.Group();
const foodGroup = new THREE.Group();
const obstacleGroup = new THREE.Group();
const particleGroup = new THREE.Group();
scene.add(snakeGroup, foodGroup, obstacleGroup, particleGroup);

const segmentGeo = new THREE.BoxGeometry(0.86, 0.78, 0.86);
const eyeGeo = new THREE.SphereGeometry(0.11, 6, 6);
const pupilGeo = new THREE.SphereGeometry(0.06, 6, 6);
const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

// Parametric torus-arc generator for custom power-up meshes.
function createTorusArcGeometry(radius, tube, radialSegments, tubularSegments, arc = Math.PI * 2) {
  const geo = new THREE.BufferGeometry();
  const vertices = [];
  const normals = [];
  const indices = [];

  for (let j = 0; j <= radialSegments; j++) {
    for (let i = 0; i <= tubularSegments; i++) {
      const u = (i / tubularSegments) * arc;
      const v = (j / radialSegments) * Math.PI * 2;

      const cx = (radius + tube * Math.cos(v)) * Math.cos(u);
      const cy = (radius + tube * Math.cos(v)) * Math.sin(u);
      const cz = tube * Math.sin(v);
      vertices.push(cx, cy, cz);

      const nx = Math.cos(v) * Math.cos(u);
      const ny = Math.cos(v) * Math.sin(u);
      const nz = Math.sin(v);
      normals.push(nx, ny, nz);
    }
  }

  for (let j = 1; j <= radialSegments; j++) {
    for (let i = 1; i <= tubularSegments; i++) {
      const a = (tubularSegments + 1) * j + i - 1;
      const b = (tubularSegments + 1) * (j - 1) + i - 1;
      const c = (tubularSegments + 1) * (j - 1) + i;
      const d = (tubularSegments + 1) * j + i;
      indices.push(a, b, d, b, c, d);
    }
  }

  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
  return geo;
}

const standardOrbGeo = new THREE.SphereGeometry(0.42, 16, 16);
const goldCoinBodyGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.12, 24);
const goldCoinRimGeo = createTorusArcGeometry(0.42, 0.045, 10, 24, Math.PI * 2);
const goldCoinEmblemGeo = new THREE.OctahedronGeometry(0.22, 0);
const magnetArchGeo = createTorusArcGeometry(0.24, 0.1, 12, 20, Math.PI);
const magnetArmGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.22, 12);
const magnetTipGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.14, 12);
const phaseOuterCrystalGeo = new THREE.OctahedronGeometry(0.44, 0);
const phaseInnerCrystalGeo = new THREE.OctahedronGeometry(0.24, 0);

const ringGeo = new THREE.RingGeometry(0.45, 0.62, 16);
const obstacleGeo = new THREE.CylinderGeometry(0.32, 0.46, 1.45, 6);
const sharedObstacleMat = new THREE.MeshStandardMaterial({
  color: 0xf43f5e,
  emissive: 0x9f1239,
  emissiveIntensity: 0.6,
  roughness: 0.25,
  metalness: 0.6
});
const particleGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);

const sharedGeometries = new Set([
  segmentGeo,
  eyeGeo,
  pupilGeo,
  standardOrbGeo,
  goldCoinBodyGeo,
  goldCoinRimGeo,
  goldCoinEmblemGeo,
  magnetArchGeo,
  magnetArmGeo,
  magnetTipGeo,
  phaseOuterCrystalGeo,
  phaseInnerCrystalGeo,
  ringGeo,
  obstacleGeo,
  particleGeo
]);

const sharedMaterials = new Set([
  eyeWhiteMat,
  pupilMat,
  sharedObstacleMat
]);

const snakeMeshPool = [];
const foodMeshPool = {
  apple: [],
  gold: [],
  magnet: [],
  phase: []
};
const obstacleMeshPool = [];

function createHeadAttachments() {
  const headExtras = new THREE.Group();
  const leftEye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
  leftEye.position.set(-0.24, 0.26, -0.32);
  const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
  leftPupil.position.set(-0.24, 0.28, -0.4);
  const rightEye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
  rightEye.position.set(0.24, 0.26, -0.32);
  const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
  rightPupil.position.set(0.24, 0.28, -0.4);
  headExtras.add(leftEye, leftPupil, rightEye, rightPupil);
  return headExtras;
}

function allocateSnakePoolSegment(idx) {
  const isHead = idx === 0;
  const mat = new THREE.MeshStandardMaterial({
    color: snakeAppearance.head,
    emissive: snakeAppearance.emissive,
    emissiveIntensity: snakeAppearance.emissiveIntensity,
    roughness: 0.28,
    metalness: 0.35,
    transparent: true,
    opacity: 1.0
  });
  const mesh = new THREE.Mesh(segmentGeo, mat);
  mesh.castShadow = !gameState.isLowPerfActive;
  mesh.receiveShadow = !gameState.isLowPerfActive;
  mesh.visible = false;
  if (isHead) {
    mesh.add(createHeadAttachments());
  }
  snakeGroup.add(mesh);
  snakeMeshPool.push(mesh);
}

function syncSnakeMeshes() {
  const isGhost = gameState.activeEffects.phase > 0;
  const total = gameState.snake.length;

  while (snakeMeshPool.length < total) {
    allocateSnakePoolSegment(snakeMeshPool.length);
  }

  for (let i = 0; i < snakeMeshPool.length; i++) {
    const mesh = snakeMeshPool[i];
    if (i >= total) {
      mesh.visible = false;
      continue;
    }
    mesh.visible = true;
    mesh.castShadow = !gameState.isLowPerfActive;
    const isHead = i === 0;
    const isTail = i === total - 1 && total > 2;
    mesh.material.color.setHex(
      isHead
        ? snakeAppearance.head
        : (isTail ? snakeAppearance.tail : (i % 2 === 0 ? snakeAppearance.bodyA : snakeAppearance.bodyB))
    );
    mesh.material.emissive.setHex(snakeAppearance.emissive);
    mesh.material.emissiveIntensity = gameState.isBoosting
      ? (isHead ? 0.75 : 0.5)
      : snakeAppearance.emissiveIntensity;
    mesh.material.opacity = isGhost ? 0.55 : 1.0;

    const taper = isHead ? 1.06 : Math.max(0.58, 1.0 - (i / (total + 4)) * 0.42);
    mesh.scale.set(taper, isHead ? 1.05 : taper * 0.92, taper);
  }
  headPointLight.color.setHex(snakeAppearance.head);
}

const particlePool = [];
for (let i = 0; i < particlePoolSize; i++) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 1 });
  const mesh = new THREE.Mesh(particleGeo, mat);
  mesh.visible = false;
  particleGroup.add(mesh);
  particlePool.push({
    mesh,
    mat,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.75,
    active: false
  });
}

function spawnBurstParticles(x, z, colorHex, count = 12) {
  const actualCount = gameState.isLowPerfActive ? Math.min(6, Math.ceil(count * 0.5)) : count;
  for (let i = 0; i < actualCount; i++) {
    const slot = particlePool[particleRingCursor];
    particleRingCursor = (particleRingCursor + 1) % particlePoolSize;

    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 1;
    slot.mesh.position.set(x, 0.5, z);
    slot.mesh.visible = true;

    const angle = Math.random() * Math.PI * 2;
    const speed = 2.2 + Math.random() * 4.5;
    slot.vx = Math.cos(angle) * speed;
    slot.vy = 2.5 + Math.random() * 4.0;
    slot.vz = Math.sin(angle) * speed;
    slot.life = 0.5 + Math.random() * 0.25;
    slot.maxLife = 0.75;
    slot.active = true;
  }
}

function createOrbVisualMesh(typeKey, cfg) {
  const castShadow = !gameState.isLowPerfActive;

  if (typeKey === 'gold') {
    const coinGroup = new THREE.Group();
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.88
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.1,
      metalness: 0.92
    });

    const disc = new THREE.Mesh(goldCoinBodyGeo, coinMat);
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = castShadow;

    const rim = new THREE.Mesh(goldCoinRimGeo, rimMat);
    rim.castShadow = castShadow;

    const emblem = new THREE.Mesh(goldCoinEmblemGeo, rimMat);
    emblem.scale.set(1.0, 1.0, 0.48);

    coinGroup.add(disc, rim, emblem);
    return coinGroup;
  }

  if (typeKey === 'magnet') {
    const magnetGroup = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.65,
      roughness: 0.24,
      metalness: 0.45
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x94a3b8,
      emissiveIntensity: 0.4,
      roughness: 0.15,
      metalness: 0.9
    });

    const arch = new THREE.Mesh(magnetArchGeo, redMat);
    arch.position.y = 0.08;
    arch.castShadow = castShadow;

    const leftArm = new THREE.Mesh(magnetArmGeo, redMat);
    leftArm.position.set(-0.24, -0.03, 0);
    leftArm.castShadow = castShadow;

    const rightArm = new THREE.Mesh(magnetArmGeo, redMat);
    rightArm.position.set(0.24, -0.03, 0);
    rightArm.castShadow = castShadow;

    const leftTip = new THREE.Mesh(magnetTipGeo, silverMat);
    leftTip.position.set(-0.24, -0.21, 0);
    leftTip.castShadow = castShadow;

    const rightTip = new THREE.Mesh(magnetTipGeo, silverMat);
    rightTip.position.set(0.24, -0.21, 0);
    rightTip.castShadow = castShadow;

    magnetGroup.add(arch, leftArm, rightArm, leftTip, rightTip);
    return magnetGroup;
  }

  if (typeKey === 'phase') {
    const crystalGroup = new THREE.Group();
    const outerMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0x6366f1,
      emissiveIntensity: 0.8,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.68
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88
    });

    const outerCrystal = new THREE.Mesh(phaseOuterCrystalGeo, outerMat);
    outerCrystal.scale.set(0.88, 1.26, 0.88);
    outerCrystal.castShadow = castShadow;

    const innerCrystal = new THREE.Mesh(phaseInnerCrystalGeo, innerMat);
    innerCrystal.scale.set(0.85, 1.15, 0.85);

    crystalGroup.add(outerCrystal, innerCrystal);
    return crystalGroup;
  }

  const sphereMat = new THREE.MeshStandardMaterial({
    color: cfg.color,
    emissive: cfg.emissive,
    emissiveIntensity: 0.78,
    roughness: 0.18,
    metalness: 0.35
  });
  const sphere = new THREE.Mesh(standardOrbGeo, sphereMat);
  sphere.castShadow = castShadow;
  return sphere;
}

function createFoodPoolSlot(typeKey) {
  const cfg = foodTypes[typeKey] || foodTypes.apple;
  const holder = new THREE.Group();
  const orb = createOrbVisualMesh(typeKey, cfg);
  holder.add(orb);

  const ringMat = new THREE.MeshBasicMaterial({
    color: cfg.color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.35;
  holder.add(ring);
  holder.visible = false;
  foodGroup.add(holder);

  return {
    type: typeKey,
    mesh: holder,
    orbMesh: orb,
    ringMesh: ring,
    inUse: false
  };
}

function disposeMeshResources(rootNode) {
  if (!rootNode) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  rootNode.traverse((node) => {
    if (node.geometry && !sharedGeometries.has(node.geometry) && !disposedGeos.has(node.geometry)) {
      disposedGeos.add(node.geometry);
      node.geometry.dispose();
    }
    if (node.material) {
      if (Array.isArray(node.material)) {
        for (let i = 0; i < node.material.length; i++) {
          const mat = node.material[i];
          if (mat && !sharedMaterials.has(mat) && !disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose();
          }
        }
      } else if (!sharedMaterials.has(node.material) && !disposedMats.has(node.material)) {
        disposedMats.add(node.material);
        node.material.dispose();
      }
    }
  });
}

function releaseFoodEntry(entry) {
  if (!entry) return;
  if (entry.poolSlot) {
    entry.poolSlot.inUse = false;
    entry.poolSlot.mesh.visible = false;
    entry.poolSlot.orbMesh.visible = true;
  } else if (entry.mesh) {
    foodGroup.remove(entry.mesh);
    disposeMeshResources(entry.mesh);
  }
}

function disposeFoodEntry(entry) {
  if (!entry) return;
  foodGroup.remove(entry.mesh);
  disposeMeshResources(entry.mesh);
}

const soundEngine = {
  ctx: null,
  masterGain: null,
  compressor: null,
  noiseBuffer: null,
  ytAudioEnabled: true,
  sfxEnabled: true,
  bgmEnabled: true,
  bgmStep: 0,
  unlocked: false,

  isOutputAllowed() {
    return this.ytAudioEnabled && !isSdkLifecyclePaused;
  },

  initContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-18, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isOutputAllowed() ? 0.85 : 0.0001, this.ctx.currentTime);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      const sampleRate = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, Math.floor(sampleRate * 0.5), sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  },

  syncMasterGain() {
    if (!this.ctx || !this.masterGain) return;
    const allow = this.isOutputAllowed() && (this.sfxEnabled || this.bgmEnabled);
    this.masterGain.gain.setValueAtTime(allow ? 0.85 : 0.0001, this.ctx.currentTime);
    if (!this.isOutputAllowed() && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (this.isOutputAllowed() && this.unlocked && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },

  unlock() {
    if (!this.isOutputAllowed()) return;
    const ctx = this.initContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!this.unlocked && ctx.state === 'running') {
      this.unlocked = true;
      try {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
      } catch (_) {}
    }
    this.syncMasterGain();
  },

  withRunningContext(callback, isBgmTone = false) {
    if (!this.isOutputAllowed()) return;
    if (isBgmTone && !this.bgmEnabled) return;
    if (!isBgmTone && !this.sfxEnabled) return;
    const ctx = this.initContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        if (this.isOutputAllowed() && (isBgmTone ? this.bgmEnabled : this.sfxEnabled)) {
          callback(ctx);
        }
      }).catch(() => {});
    } else {
      callback(ctx);
    }
  },

  setYoutubeAudioEnabled(isAudioEnabled) {
    this.ytAudioEnabled = Boolean(isAudioEnabled);
    this.syncMasterGain();
  },

  suspendForLifecycle() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    }
  },

  resumeFromLifecycle() {
    this.syncMasterGain();
  },

  updateAudioHud() {
    if (dom.iconSoundOn && dom.iconSoundOff) {
      dom.iconSoundOn.classList.toggle('hidden', !this.sfxEnabled);
      dom.iconSoundOff.classList.toggle('hidden', this.sfxEnabled);
    }
    if (dom.btnMute) {
      dom.btnMute.setAttribute('aria-pressed', String(this.sfxEnabled));
      dom.btnMute.setAttribute('aria-label', 'Toggle Sound Effects');
    }
    if (dom.labelSoundState) {
      dom.labelSoundState.textContent = this.sfxEnabled ? 'SFX: On' : 'SFX: Off';
      dom.labelSoundState.className = this.sfxEnabled
        ? 'hud-btn-label hud-sfx-label text-emerald-300'
        : 'hud-btn-label hud-sfx-label text-rose-400';
    }

    if (dom.btnBgm) {
      dom.btnBgm.setAttribute('aria-pressed', String(this.bgmEnabled));
      dom.btnBgm.setAttribute('aria-label', 'Toggle Background Music');
    }
    if (dom.labelBgm) {
      dom.labelBgm.textContent = this.bgmEnabled ? 'BGM: On' : 'BGM: Off';
      dom.labelBgm.className = this.bgmEnabled
        ? 'hud-btn-label'
        : 'hud-btn-label text-rose-400';
    }
    if (dom.iconBgm && dom.iconBgmOff) {
      dom.iconBgm.classList.toggle('hidden', !this.bgmEnabled);
      dom.iconBgmOff.classList.toggle('hidden', this.bgmEnabled);
    }
  },

  setMuted(muteState) {
    this.setYoutubeAudioEnabled(!muteState);
  },

  toggleSfx() {
    this.unlock();
    this.sfxEnabled = !this.sfxEnabled;
    this.syncMasterGain();
    this.updateAudioHud();
    if (this.sfxEnabled && this.ytAudioEnabled) this.playPowerup();
  },

  toggleMute() {
    this.toggleSfx();
  },

  toggleBgm() {
    this.unlock();
    this.bgmEnabled = !this.bgmEnabled;
    this.syncMasterGain();
    this.updateAudioHud();
    this.playUiClick();
  },

  playTone(freq, type, duration, peakGain = 0.35, slideFreq = null, delaySec = 0, isBgmTone = false) {
    this.withRunningContext((ctx) => {
      try {
        const start = ctx.currentTime + delaySec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, freq), start);
        if (slideFreq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideFreq), start + duration);
        }
        const attack = Math.min(0.012, duration * 0.2);
        const hold = Math.max(attack + 0.01, duration * 0.65);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(peakGain, start + attack);
        gain.gain.setValueAtTime(peakGain * 0.85, start + hold);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

        osc.connect(gain);
        gain.connect(this.compressor || ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.01);
      } catch (_) {}
    }, isBgmTone);
  },

  playNoise(duration = 0.2, peakGain = 0.3, filterFreq = 1200, delaySec = 0) {
    this.withRunningContext((ctx) => {
      if (!this.noiseBuffer) return;
      try {
        const start = ctx.currentTime + delaySec;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(filterFreq, start);
        filter.Q.setValueAtTime(1.2, start);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(peakGain, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.compressor || ctx.destination);
        src.start(start);
        src.stop(start + duration);
      } catch (_) {}
    }, false);
  },

  playUiClick() {
    this.playTone(580, 'triangle', 0.08, 0.32, 880, 0);
    this.playTone(880, 'sine', 0.07, 0.24, 1180, 0.03);
  },

  playStartFanfare() {
    const chord = [440, 554.37, 659.25, 880];
    for (let idx = 0; idx < chord.length; idx++) {
      const freq = chord[idx];
      this.playTone(freq, 'triangle', 0.16, 0.34, freq * 1.03, idx * 0.065);
      this.playTone(freq * 0.5, 'sawtooth', 0.14, 0.18, null, idx * 0.065);
    }
  },

  playTurn() {
    this.playTone(310, 'triangle', 0.075, 0.28, 460, 0);
    this.playNoise(0.045, 0.12, 1800, 0);
  },

  playStep(stepIndex = 0) {
    if (this.bgmEnabled && gameState.status === 'PLAYING') {
      const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
      const note = bassNotes[stepIndex % bassNotes.length];
      this.playTone(note, 'triangle', 0.09, 0.16, note * 0.98, 0, true);
      if (stepIndex % 2 === 0) {
        this.playTone(note * 2, 'sine', 0.05, 0.08, null, 0, true);
      }
    }
  },

  playEat(combo = 1) {
    const base = 460 + Math.min(combo * 65, 600);
    this.playTone(base, 'triangle', 0.14, 0.42, base * 1.35, 0);
    this.playTone(base * 1.25, 'sine', 0.16, 0.35, base * 1.6, 0.05);
    this.playTone(base * 1.5, 'square', 0.18, 0.22, base * 2.0, 0.1);
  },

  playPowerup() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (let idx = 0; idx < notes.length; idx++) {
      const note = notes[idx];
      this.playTone(note, 'triangle', 0.15, 0.38, note * 1.06, idx * 0.055);
      this.playTone(note * 0.5, 'sine', 0.15, 0.22, null, idx * 0.055);
    }
  },

  playBoost() {
    this.playTone(180, 'sawtooth', 0.18, 0.32, 420, 0);
    this.playTone(270, 'square', 0.16, 0.22, 580, 0.02);
    this.playNoise(0.16, 0.25, 2200, 0);
  },

  playCrash() {
    this.playNoise(0.42, 0.48, 650, 0);
    this.playTone(220, 'sawtooth', 0.38, 0.42, 48, 0);
    this.playTone(130, 'square', 0.45, 0.36, 36, 0.07);
  }
};

// ==========================================
// GAMEPLAY LOGIC
// ==========================================

function rebuildOccupancyGrid() {
  occupancyGrid.fill(0);
  for (let i = 0; i < gameState.snake.length; i++) {
    const seg = gameState.snake[i];
    const idx = (seg.z + halfGrid) * gridSize + (seg.x + halfGrid);
    if (idx >= 0 && idx < totalCells) occupancyGrid[idx] = 1;
  }
  for (let i = 0; i < gameState.foods.length; i++) {
    const food = gameState.foods[i];
    const idx = (food.z + halfGrid) * gridSize + (food.x + halfGrid);
    if (idx >= 0 && idx < totalCells) occupancyGrid[idx] = 2;
  }
  for (let i = 0; i < gameState.obstacles.length; i++) {
    const obstacle = gameState.obstacles[i];
    const idx = (obstacle.z + halfGrid) * gridSize + (obstacle.x + halfGrid);
    if (idx >= 0 && idx < totalCells) occupancyGrid[idx] = 3;
  }
}

function isCellOccupied(x, z) {
  if (x < -halfGrid || x > halfGrid || z < -halfGrid || z > halfGrid) return true;
  return occupancyGrid[(z + halfGrid) * gridSize + (x + halfGrid)] !== 0;
}

function getRandomFreeCell(minHeadDist = 2) {
  rebuildOccupancyGrid();
  const head = gameState.snake[0];
  for (let attempt = 0; attempt < 120; attempt++) {
    const x = Math.floor(Math.random() * gridSize) - halfGrid;
    const z = Math.floor(Math.random() * gridSize) - halfGrid;
    if (head && Math.abs(head.x - x) <= minHeadDist && Math.abs(head.z - z) <= minHeadDist) continue;
    if (!isCellOccupied(x, z)) return { x, z };
  }
  for (let z = -halfGrid; z <= halfGrid; z++) {
    for (let x = -halfGrid; x <= halfGrid; x++) {
      if (!isCellOccupied(x, z)) return { x, z };
    }
  }
  return { x: 0, z: 0 };
}

function preallocateMatchPools() {
  while (snakeMeshPool.length < snakeInitialPoolSize) {
    allocateSnakePoolSegment(snakeMeshPool.length);
  }
  for (let k = 0; k < allFoodTypeKeys.length; k++) {
    const typeKey = allFoodTypeKeys[k];
    const bucket = foodMeshPool[typeKey];
    while (bucket.length < foodPoolPerType) {
      bucket.push(createFoodPoolSlot(typeKey));
    }
  }
  while (obstacleMeshPool.length < obstaclePoolSize) {
    const pillar = new THREE.Mesh(obstacleGeo, sharedObstacleMat);
    pillar.castShadow = !gameState.isLowPerfActive;
    pillar.receiveShadow = !gameState.isLowPerfActive;
    pillar.visible = false;
    obstacleGroup.add(pillar);
    obstacleMeshPool.push({ mesh: pillar, inUse: false });
  }
}

function spawnFood(typeKey = 'apple') {
  const pos = getRandomFreeCell(2);
  const bucket = foodMeshPool[typeKey] || foodMeshPool.apple;
  let slot = null;
  for (let i = 0; i < bucket.length; i++) {
    if (!bucket[i].inUse) {
      slot = bucket[i];
      break;
    }
  }
  if (!slot) {
    slot = createFoodPoolSlot(typeKey);
    bucket.push(slot);
  }

  slot.inUse = true;
  slot.mesh.position.set(pos.x, 0.5, pos.z);
  slot.mesh.visible = true;
  slot.orbMesh.visible = true;
  slot.orbMesh.rotation.set(0, 0, 0);
  slot.orbMesh.position.set(0, 0, 0);
  slot.ringMesh.scale.set(1, 1, 1);

  gameState.foods.push({
    x: pos.x,
    z: pos.z,
    type: typeKey,
    mesh: slot.mesh,
    orbMesh: slot.orbMesh,
    ringMesh: slot.ringMesh,
    poolSlot: slot,
    ttl: typeKey === 'apple' ? null : 11.0
  });
  rebuildOccupancyGrid();
}

function clearFoods() {
  for (let i = 0; i < gameState.foods.length; i++) {
    releaseFoodEntry(gameState.foods[i]);
  }
  gameState.foods = [];
  for (let k = 0; k < allFoodTypeKeys.length; k++) {
    const typeKey = allFoodTypeKeys[k];
    const bucket = foodMeshPool[typeKey];
    while (bucket.length > 0) {
      const slot = bucket.pop();
      disposeFoodEntry(slot);
    }
  }
}

function clearObstacles() {
  while (obstacleMeshPool.length > 0) {
    const slot = obstacleMeshPool.pop();
    obstacleGroup.remove(slot.mesh);
    disposeMeshResources(slot.mesh);
  }
  while (obstacleGroup.children.length > 0) {
    const child = obstacleGroup.children[0];
    obstacleGroup.remove(child);
    disposeMeshResources(child);
  }
  gameState.obstacles = [];
}

function clearSnakeMeshes() {
  while (snakeMeshPool.length > 0) {
    const mesh = snakeMeshPool.pop();
    snakeGroup.remove(mesh);
    disposeMeshResources(mesh);
  }
}

function spawnObstacle() {
  const pos = getRandomFreeCell(3);
  if (Math.abs(pos.x) <= 2 && Math.abs(pos.z) <= 2) return;

  let slot = null;
  for (let i = 0; i < obstacleMeshPool.length; i++) {
    if (!obstacleMeshPool[i].inUse) {
      slot = obstacleMeshPool[i];
      break;
    }
  }
  if (!slot) {
    const pillar = new THREE.Mesh(obstacleGeo, sharedObstacleMat);
    obstacleGroup.add(pillar);
    slot = { mesh: pillar, inUse: false };
    obstacleMeshPool.push(slot);
  }

  slot.inUse = true;
  slot.mesh.position.set(pos.x, 0.72, pos.z);
  slot.mesh.castShadow = !gameState.isLowPerfActive;
  slot.mesh.receiveShadow = !gameState.isLowPerfActive;
  slot.mesh.visible = true;

  gameState.obstacles.push({
    x: pos.x,
    z: pos.z,
    mesh: slot.mesh,
    poolSlot: slot
  });
  rebuildOccupancyGrid();
}

function spawnFloatingCallout(text, colorClass = 'text-cyan-300') {
  const container = dom.floatingCallouts;
  if (!container) return;
  const el = document.createElement('div');
  el.className = `font-display font-black text-sm sm:text-base ${colorClass} drop-shadow-md pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 transition-all duration-700 opacity-100`;
  el.textContent = text;
  container.appendChild(el);
  requestAnimationFrame(() => {
    el.style.transform = 'translate(-50%, -110%) scale(1.15)';
    el.style.opacity = '0';
  });
  setTimeout(() => {
    if (el.parentNode) el.parentNode.removeChild(el);
  }, 720);
}

function resetMatchState() {
  gameState.score = 0;
  gameState.bestScore = ytPlayablesBridge.loadBestScore(gameState.mode);
  gameState.combo = 1;
  gameState.comboTimer = 0;
  gameState.level = 1;
  gameState.boostEnergy = 100;
  gameState.isBoosting = false;
  gameState.activeEffects = { doubleScore: 0, magnet: 0, phase: 0 };

  gameState.snake = [
    { x: 0, z: 1 },
    { x: 0, z: 2 },
    { x: 0, z: 3 }
  ];
  gameState.prevSnake = gameState.snake.map((seg) => ({ ...seg }));
  gameState.dir = { x: 0, z: -1 };
  gameState.nextDirection = null;
  gameState.inputQueue = [];
  gameState.moveProgress = 0;
  gameState.baseStepInterval = 0.145;
  gameState.coyoteActive = false;
  gameState.coyoteTimer = 0;
  gameState.coyoteReason = '';

  rebuildArenaBorders();
  clearFoods();
  clearObstacles();
  clearSnakeMeshes();
  preallocateMatchPools();
  rebuildOccupancyGrid();

  if (gameState.mode === 'rush') {
    for (let i = 0; i < 6; i++) spawnObstacle();
  }

  spawnFood('apple');
  syncSnakeMeshes();
  updateSnakeVisualPositions(1.0);
  updateHud();
}

function startGame() {
  soundEngine.unlock();
  soundEngine.playStartFanfare();
  resetMatchState();
  gameState.status = 'PLAYING';
  if (dom.modalMenu) {
    dom.modalMenu.classList.add('hidden');
    dom.modalMenu.setAttribute('aria-hidden', 'true');
  }
  if (dom.modalPause) {
    dom.modalPause.classList.add('hidden');
    dom.modalPause.setAttribute('aria-hidden', 'true');
  }
  if (dom.modalGameover) {
    dom.modalGameover.classList.add('hidden');
    dom.modalGameover.setAttribute('aria-hidden', 'true');
  }
  if (dom.canvas && typeof dom.canvas.focus === 'function') {
    dom.canvas.focus({ preventScroll: true });
  }
}

function pauseGame() {
  if (gameState.status !== 'PLAYING') {
    ytPlayablesBridge.saveBestScore(gameState.mode, gameState.bestScore);
    return;
  }
  soundEngine.playUiClick();
  gameState.status = 'PAUSED';
  gameState.isBoosting = false;
  ytPlayablesBridge.saveBestScore(gameState.mode, gameState.bestScore);
  if (dom.modalPause) {
    dom.modalPause.classList.remove('hidden');
    dom.modalPause.setAttribute('aria-hidden', 'false');
  }
  if (dom.btnResume && typeof dom.btnResume.focus === 'function') {
    dom.btnResume.focus({ preventScroll: true });
  }
}

function resumeGame() {
  if (gameState.status !== 'PAUSED') return;
  isSdkLifecyclePaused = false;
  lastFrameTime = performance.now();
  soundEngine.resumeFromLifecycle();
  soundEngine.playUiClick();
  gameState.status = 'PLAYING';
  if (dom.modalPause) {
    dom.modalPause.classList.add('hidden');
    dom.modalPause.setAttribute('aria-hidden', 'true');
  }
  if (dom.canvas && typeof dom.canvas.focus === 'function') {
    dom.canvas.focus({ preventScroll: true });
  }
  if (activeRafId === null && softwareTimerId === null) {
    activeRafId = requestAnimationFrame(animateFrame);
  }
}

function openMainMenu() {
  soundEngine.playUiClick();
  gameState.status = 'MENU';
  gameState.isBoosting = false;
  if (dom.modalPause) {
    dom.modalPause.classList.add('hidden');
    dom.modalPause.setAttribute('aria-hidden', 'true');
  }
  if (dom.modalGameover) {
    dom.modalGameover.classList.add('hidden');
    dom.modalGameover.setAttribute('aria-hidden', 'true');
  }
  if (dom.modalMenu) {
    dom.modalMenu.classList.remove('hidden');
    dom.modalMenu.setAttribute('aria-hidden', 'false');
  }
  resetMatchState();
  if (dom.btnStartGame && typeof dom.btnStartGame.focus === 'function') {
    dom.btnStartGame.focus({ preventScroll: true });
  }
}

function showGameOverModal() {
  if (gameState.status !== 'GAMEOVER') return;
  if (dom.btnRewardedAd) {
    const canShowRewardedAd = Boolean(
      window.ytgame &&
      ytgame.IN_PLAYABLES_ENV &&
      ytgame.ads &&
      typeof ytgame.ads.requestRewardedAd === 'function'
    );
    dom.btnRewardedAd.classList.toggle('hidden', !canShowRewardedAd);
  }
  if (dom.modalGameover) {
    dom.modalGameover.classList.remove('hidden');
    dom.modalGameover.setAttribute('aria-hidden', 'false');
  }
  if (dom.btnPlayAgain && typeof dom.btnPlayAgain.focus === 'function') {
    dom.btnPlayAgain.focus({ preventScroll: true });
  }
}

function triggerGameOver(reasonText) {
  soundEngine.playCrash();
  gameState.status = 'GAMEOVER';
  gameState.isBoosting = false;

  const head = gameState.snake[0];
  if (head) {
    spawnBurstParticles(head.x, head.z, 0xf43f5e, 24);
  }

  const prevBest = ytPlayablesBridge.loadBestScore(gameState.mode);
  const reachedNewBest = gameState.score > prevBest || gameState.score >= gameState.bestScore;
  if (gameState.score > gameState.bestScore) {
    gameState.bestScore = gameState.score;
  }
  ytPlayablesBridge.saveBestScore(gameState.mode, gameState.bestScore);
  if (reachedNewBest && gameState.bestScore > 0) {
    ytPlayablesBridge.sendScore(gameState.bestScore);
  } else {
    ytPlayablesBridge.sendScore(gameState.score);
  }
  updateHud();

  if (dom.gameoverReason) dom.gameoverReason.textContent = reasonText;
  if (dom.goScore) dom.goScore.textContent = formatScoreNumber(gameState.score);
  if (dom.goBest) dom.goBest.textContent = formatScoreNumber(gameState.bestScore);
  if (dom.goLength) dom.goLength.textContent = String(gameState.snake.length);

  if (window.ytgame && ytgame.ads && typeof ytgame.ads.requestInterstitialAd === 'function') {
    ytPlayablesBridge.requestInterstitialAd(showGameOverModal);
    return;
  }

  showGameOverModal();
}

function evaluateGridStep(fromCell, dir, outResult = scratchStepOutcome) {
  let nextX = fromCell.x + dir.x;
  let nextZ = fromCell.z + dir.z;

  if (nextX < -halfGrid || nextX > halfGrid || nextZ < -halfGrid || nextZ > halfGrid) {
    if (gameState.mode === 'portal' || gameState.activeEffects.phase > 0) {
      if (nextX < -halfGrid) nextX = halfGrid;
      else if (nextX > halfGrid) nextX = -halfGrid;
      if (nextZ < -halfGrid) nextZ = halfGrid;
      else if (nextZ > halfGrid) nextZ = -halfGrid;
    } else {
      outResult.fatal = true;
      outResult.reason = 'Your viper crashed into the outer cyber-wall.';
      outResult.nextX = nextX;
      outResult.nextZ = nextZ;
      return outResult;
    }
  }

  if (gameState.activeEffects.phase <= 0) {
    for (let i = 0; i < gameState.obstacles.length; i++) {
      const ob = gameState.obstacles[i];
      if (ob.x === nextX && ob.z === nextZ) {
        outResult.fatal = true;
        outResult.reason = 'Crystal hazard impact! Collect Purple Phase Orbs to pass through pillars.';
        outResult.nextX = nextX;
        outResult.nextZ = nextZ;
        return outResult;
      }
    }
    for (let i = 0; i < gameState.snake.length - 1; i++) {
      if (gameState.snake[i].x === nextX && gameState.snake[i].z === nextZ) {
        outResult.fatal = true;
        outResult.reason = 'Your viper bit its own energized tail.';
        outResult.nextX = nextX;
        outResult.nextZ = nextZ;
        return outResult;
      }
    }
  }

  outResult.fatal = false;
  outResult.reason = '';
  outResult.nextX = nextX;
  outResult.nextZ = nextZ;
  return outResult;
}

function snapSnakeToGrid() {
  for (let i = 0; i < gameState.snake.length; i++) {
    if (!gameState.prevSnake[i]) {
      gameState.prevSnake[i] = { x: gameState.snake[i].x, z: gameState.snake[i].z };
    } else {
      gameState.prevSnake[i].x = gameState.snake[i].x;
      gameState.prevSnake[i].z = gameState.snake[i].z;
    }
  }
  gameState.prevSnake.length = gameState.snake.length;
  gameState.moveProgress = 0;
}

function queueDirection(nx, nz) {
  if (gameState.status !== 'PLAYING') return false;

  // Coyote-time grace rescue: allow a valid perpendicular turn to cancel an imminent crash.
  if (gameState.coyoteActive && gameState.coyoteTimer > 0) {
    const cur = gameState.dir;
    const isOpposite = nx === -cur.x && nz === -cur.z;
    const isSame = nx === cur.x && nz === cur.z;
    if (!isOpposite && !isSame && gameState.snake.length > 0) {
      scratchDir.x = nx;
      scratchDir.z = nz;
      const check = evaluateGridStep(gameState.snake[0], scratchDir);
      if (!check.fatal) {
        gameState.coyoteActive = false;
        gameState.coyoteTimer = 0;
        gameState.coyoteReason = '';
        snapSnakeToGrid();
        gameState.inputQueue = [{ x: nx, z: nz }];
        gameState.nextDirection = gameState.inputQueue[0];
        soundEngine.playTurn();
        performGridStep();
        updateSnakeVisualPositions(0);
        return true;
      }
    }
    return false;
  }

  const lastDir = gameState.inputQueue.length > 0
    ? gameState.inputQueue[gameState.inputQueue.length - 1]
    : gameState.dir;

  if (nx === lastDir.x && nz === lastDir.z) {
    return false;
  }

  if (nx === -lastDir.x && nz === -lastDir.z) {
    const isPerpToCurrent = (nx * gameState.dir.x + nz * gameState.dir.z) === 0;
    if (gameState.inputQueue.length === 1 && isPerpToCurrent) {
      gameState.inputQueue[0] = { x: nx, z: nz };
      gameState.nextDirection = gameState.inputQueue[0];
      soundEngine.playTurn();
      return true;
    }
    return false;
  }

  if (gameState.inputQueue.length < 3) {
    gameState.inputQueue.push({ x: nx, z: nz });
    gameState.nextDirection = gameState.inputQueue[0] || null;
    soundEngine.playTurn();
    return true;
  }
  return false;
}

function queueRelativeTurn(turnLeft) {
  if (gameState.status !== 'PLAYING') return false;
  const baseDir = (!gameState.coyoteActive && gameState.inputQueue.length > 0)
    ? gameState.inputQueue[gameState.inputQueue.length - 1]
    : gameState.dir;
  const nx = turnLeft ? baseDir.z : -baseDir.z;
  const nz = turnLeft ? -baseDir.x : baseDir.x;
  return queueDirection(nx, nz);
}

function performGridStep() {
  const head = gameState.snake[0];
  if (!head) return;

  let chosenDir = gameState.dir;
  if (gameState.inputQueue.length > 0) {
    chosenDir = gameState.inputQueue.shift();
  }
  gameState.nextDirection = gameState.inputQueue[0] || null;

  let stepOutcome = evaluateGridStep(head, chosenDir);

  while (stepOutcome.fatal && gameState.inputQueue.length > 0) {
    const candidate = gameState.inputQueue.shift();
    gameState.nextDirection = gameState.inputQueue[0] || null;
    const isOpposite = candidate.x === -gameState.dir.x && candidate.z === -gameState.dir.z;
    if (!isOpposite) {
      const altOutcome = evaluateGridStep(head, candidate, scratchAltStepOutcome);
      if (!altOutcome.fatal) {
        chosenDir = candidate;
        stepOutcome = altOutcome;
        break;
      }
    }
  }

  gameState.dir = chosenDir;

  if (stepOutcome.fatal) {
    snapSnakeToGrid();
    gameState.coyoteActive = true;
    gameState.coyoteTimer = gameState.coyoteDuration;
    gameState.coyoteReason = stepOutcome.reason;
    return;
  }

  for (let i = 0; i < gameState.snake.length; i++) {
    if (!gameState.prevSnake[i]) {
      gameState.prevSnake[i] = { x: gameState.snake[i].x, z: gameState.snake[i].z };
    } else {
      gameState.prevSnake[i].x = gameState.snake[i].x;
      gameState.prevSnake[i].z = gameState.snake[i].z;
    }
  }
  gameState.prevSnake.length = gameState.snake.length;

  const nextX = stepOutcome.nextX;
  const nextZ = stepOutcome.nextZ;

  gameState.snake.unshift({ x: nextX, z: nextZ });
  rebuildOccupancyGrid();

  if (gameState.activeEffects.magnet > 0) {
    for (let i = 0; i < gameState.foods.length; i++) {
      const food = gameState.foods[i];
      const dx = nextX - food.x;
      const dz = nextZ - food.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.1 && dist <= 5.5) {
        const candX = food.x + Math.sign(dx);
        const candZ = food.z + Math.sign(dz);
        const hitsHead = candX === nextX && candZ === nextZ;
        if (hitsHead || !isCellOccupied(candX, candZ)) {
          food.x = candX;
          food.z = candZ;
          food.mesh.position.x = food.x;
          food.mesh.position.z = food.z;
          rebuildOccupancyGrid();
        }
      }
    }
  }

  let ateIndex = -1;
  for (let i = 0; i < gameState.foods.length; i++) {
    if (gameState.foods[i].x === nextX && gameState.foods[i].z === nextZ) {
      ateIndex = i;
      break;
    }
  }

  if (ateIndex !== -1) {
    const eaten = gameState.foods[ateIndex];
    const cfg = foodTypes[eaten.type] || foodTypes.apple;

    releaseFoodEntry(eaten);
    gameState.foods.splice(ateIndex, 1);

    if (gameState.comboTimer > 0) {
      gameState.combo = Math.min(8, gameState.combo + 1);
    } else {
      gameState.combo = 1;
    }
    gameState.comboTimer = 4.2;

    const modeMult = gameState.mode === 'rush' ? 1.5 : 1.0;
    const goldMult = gameState.activeEffects.doubleScore > 0 ? 2 : 1;
    const earned = Math.round(cfg.points * gameState.combo * modeMult * goldMult);
    gameState.score += earned;
    gameState.boostEnergy = Math.min(100, gameState.boostEnergy + 22);

    if (gameState.score > gameState.bestScore) {
      gameState.bestScore = gameState.score;
      ytPlayablesBridge.saveBestScore(gameState.mode, gameState.bestScore);
    }

    if (cfg.effect && cfg.duration) {
      gameState.activeEffects[cfg.effect] = cfg.duration;
      soundEngine.playPowerup();
      spawnFloatingCallout(`${cfg.label} (+${earned})`, 'text-amber-300');
    } else {
      soundEngine.playEat(gameState.combo);
      const comboText = gameState.combo > 1 ? ` x${gameState.combo}` : '';
      spawnFloatingCallout(`+${earned}${comboText}`, 'text-cyan-300');
    }

    spawnBurstParticles(nextX, nextZ, cfg.color, 14);

    const newLevel = Math.floor(gameState.snake.length / 4) + 1;
    if (newLevel > gameState.level) {
      gameState.level = newLevel;
      gameState.baseStepInterval = Math.max(0.078, 0.145 - (gameState.level - 1) * 0.0055);
      if (gameState.mode === 'rush' && gameState.obstacles.length < 16) {
        spawnObstacle();
      }
    }

    let hasApple = false;
    for (let i = 0; i < gameState.foods.length; i++) {
      if (gameState.foods[i].type === 'apple') {
        hasApple = true;
        break;
      }
    }
    if (!hasApple) {
      spawnFood('apple');
    }
    if (gameState.foods.length < 2 && Math.random() < 0.42) {
      const pick = specialFoodTypes[Math.floor(Math.random() * specialFoodTypes.length)];
      spawnFood(pick);
    }

    if (cfg.grow > 1) {
      const tail = gameState.snake[gameState.snake.length - 1];
      gameState.snake.push({ x: tail.x, z: tail.z });
      gameState.prevSnake.push({ x: tail.x, z: tail.z });
    }
    const prevTail = gameState.prevSnake[gameState.prevSnake.length - 1];
    while (gameState.prevSnake.length < gameState.snake.length) {
      gameState.prevSnake.push({ x: prevTail.x, z: prevTail.z });
    }

    syncSnakeMeshes();
    const scoreEl = dom.hudScore;
    if (scoreEl) {
      scoreEl.classList.remove('score-pop');
      void scoreEl.offsetWidth;
      scoreEl.classList.add('score-pop');
    }
  } else {
    gameState.snake.pop();
    soundEngine.bgmStep = (soundEngine.bgmStep + 1) % 16;
    soundEngine.playStep(soundEngine.bgmStep);
  }

  rebuildOccupancyGrid();
  updateHud();
}

// Sub-step linear interpolation with portal wrap guard.
function updateSnakeVisualPositions(alpha) {
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  const now = performance.now() * 0.008;

  for (let i = 0; i < gameState.snake.length; i++) {
    const mesh = snakeMeshPool[i];
    if (!mesh) continue;
    const cur = gameState.snake[i];
    const prev = gameState.prevSnake[i] || cur;

    const wrapped = Math.abs(cur.x - prev.x) > 1.5 || Math.abs(cur.z - prev.z) > 1.5;
    const ix = wrapped ? cur.x : prev.x + (cur.x - prev.x) * clampedAlpha;
    const iz = wrapped ? cur.z : prev.z + (cur.z - prev.z) * clampedAlpha;

    const bob = i === 0 ? 0.42 : 0.38 + Math.sin(now - i * 0.55) * 0.05;
    mesh.position.set(ix, bob, iz);

    if (i === 0) {
      mesh.rotation.y = Math.atan2(-gameState.dir.x, -gameState.dir.z);
      if (headPointLight.visible) {
        headPointLight.position.set(ix, 2.2, iz);
      }
    } else {
      const ahead = gameState.snake[i - 1];
      if (ahead) {
        const dx = ahead.x - cur.x;
        const dz = ahead.z - cur.z;
        if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) {
          mesh.rotation.y = Math.atan2(-dx, -dz);
        }
      }
    }
  }
}

function updateCamera(dt) {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const portraitZoomOut = aspect < 1 ? (1 / Math.max(0.28, aspect)) * 0.72 : 1.0;

  if (gameState.status === 'MENU') {
    const t = performance.now() * 0.00035;
    targetCamPos.set(Math.sin(t) * 22, 18 * portraitZoomOut, Math.cos(t) * 22);
    targetCamLook.set(0, 0, 0);
    currentCamPos.lerp(targetCamPos, Math.min(1, dt * 3));
    currentCamLook.lerp(targetCamLook, Math.min(1, dt * 4));
    camera.position.copy(currentCamPos);
    camera.lookAt(currentCamLook);
    return;
  }

  const headMesh = snakeMeshPool[0];
  const hx = headMesh ? headMesh.position.x : 0;
  const hz = headMesh ? headMesh.position.z : 0;
  const camId = cameraModes[gameState.cameraIndex].id;

  if (camId === 'chase') {
    const backDist = 6.8;
    const upHeight = 4.6 * Math.max(1, portraitZoomOut * 0.85);
    targetCamPos.set(hx - gameState.dir.x * backDist, upHeight, hz - gameState.dir.z * backDist);
    targetCamLook.set(hx + gameState.dir.x * 4.5, 0.4, hz + gameState.dir.z * 4.5);
  } else if (camId === 'top') {
    const height = 28 * portraitZoomOut;
    targetCamPos.set(hx * 0.2, height, hz * 0.2 + 2.5);
    targetCamLook.set(hx * 0.15, 0, hz * 0.15);
  } else {
    const height = 21.5 * portraitZoomOut;
    const zOffset = 18.5 * portraitZoomOut;
    targetCamPos.set(hx * 0.32, height, hz * 0.32 + zOffset);
    targetCamLook.set(hx * 0.22, 0, hz * 0.22 - 1.0);
  }

  currentCamPos.lerp(targetCamPos, Math.min(1, dt * 6.5));
  currentCamLook.lerp(targetCamLook, Math.min(1, dt * 8.5));
  camera.position.copy(currentCamPos);
  camera.lookAt(currentCamLook);
}

// Software-WebGL fence pacing so headless/CPU rasterizers do not queue back-to-back frames.
function afterSoftwareDraw(cb) {
  if (isSdkLifecyclePaused) return;
  const gl = renderer.getContext();
  if (gl && typeof gl.fenceSync === 'function') {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (isSdkLifecyclePaused) {
        gl.deleteSync(sync);
        softwareTimerId = null;
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        softwareTimerId = setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        softwareTimerId = setTimeout(() => {
          softwareTimerId = null;
          if (!isSdkLifecyclePaused) {
            activeRafId = requestAnimationFrame(cb);
          }
        }, 65);
      }
    };
    softwareTimerId = setTimeout(poll, 5);
  } else {
    softwareTimerId = setTimeout(() => {
      softwareTimerId = null;
      if (!isSdkLifecyclePaused) {
        activeRafId = requestAnimationFrame(cb);
      }
    }, 65);
  }
}

function animateFrame(now) {
  activeRafId = null;
  if (isSdkLifecyclePaused) return;

  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  starField.rotation.y += dt * 0.03;

  for (let i = gameState.foods.length - 1; i >= 0; i--) {
    const food = gameState.foods[i];
    food.orbMesh.rotation.y += dt * 2.4;
    if (food.type === 'phase') {
      food.orbMesh.rotation.z = Math.sin(now * 0.004 + i) * 0.18;
    } else if (food.type === 'magnet') {
      food.orbMesh.rotation.z = Math.sin(now * 0.004 + i) * 0.15;
    }
    food.orbMesh.position.y = Math.sin(now * 0.005 + i) * 0.14;
    const pulse = 1 + Math.sin(now * 0.007 + i) * 0.15;
    food.ringMesh.scale.set(pulse, pulse, 1);

    if (food.ttl !== null && gameState.status === 'PLAYING') {
      food.ttl -= dt;
      if (food.ttl <= 2.5) {
        food.orbMesh.visible = Math.floor(now / 120) % 2 === 0;
      }
      if (food.ttl <= 0) {
        releaseFoodEntry(food);
        gameState.foods.splice(i, 1);
        rebuildOccupancyGrid();
      }
    }
  }

  for (let i = 0; i < particlePoolSize; i++) {
    const particle = particlePool[i];
    if (!particle.active) continue;
    particle.life -= dt;
    if (particle.life <= 0) {
      particle.active = false;
      particle.mesh.visible = false;
      continue;
    }
    particle.vy -= 9.8 * dt;
    particle.mesh.position.x += particle.vx * dt;
    particle.mesh.position.y = Math.max(0.1, particle.mesh.position.y + particle.vy * dt);
    particle.mesh.position.z += particle.vz * dt;
    particle.mesh.rotation.x += 5 * dt;
    particle.mesh.rotation.y += 5 * dt;
    particle.mat.opacity = Math.max(0, particle.life / particle.maxLife);
  }

  if (gameState.status === 'PLAYING') {
    if (gameState.comboTimer > 0) {
      gameState.comboTimer = Math.max(0, gameState.comboTimer - dt);
      if (gameState.comboTimer === 0 && gameState.combo > 1) {
        gameState.combo = 1;
        updateHud();
      }
    }

    let effectsChanged = false;
    for (let i = 0; i < effectKeys.length; i++) {
      const key = effectKeys[i];
      if (gameState.activeEffects[key] > 0) {
        const prevCeil = Math.ceil(gameState.activeEffects[key]);
        gameState.activeEffects[key] = Math.max(0, gameState.activeEffects[key] - dt);
        if (Math.ceil(gameState.activeEffects[key]) !== prevCeil) {
          effectsChanged = true;
        }
        if (gameState.activeEffects[key] === 0 && key === 'phase') {
          syncSnakeMeshes();
        }
      }
    }
    if (effectsChanged) updateHud();

    let speedMultiplier = 1.0;
    if (gameState.isBoosting && gameState.boostEnergy > 2) {
      speedMultiplier = 1.85;
      gameState.boostEnergy = Math.max(0, gameState.boostEnergy - dt * 38);
      boostTrailTimer += dt;
      if (boostTrailTimer > (gameState.isLowPerfActive ? 0.11 : 0.06)) {
        boostTrailTimer = 0;
        const tail = gameState.snake[gameState.snake.length - 1];
        if (tail) {
          spawnBurstParticles(tail.x, tail.z, snakeAppearance.head, 2);
        }
      }
      if (gameState.boostEnergy <= 0) {
        gameState.isBoosting = false;
      }
      updateBoostBarHud();
    } else {
      gameState.isBoosting = false;
      if (gameState.boostEnergy < 100) {
        gameState.boostEnergy = Math.min(100, gameState.boostEnergy + dt * 14);
        updateBoostBarHud();
      }
    }

    if (gameState.coyoteActive) {
      gameState.coyoteTimer = Math.max(0, gameState.coyoteTimer - dt);
      if (gameState.coyoteTimer <= 0) {
        const reason = gameState.coyoteReason || 'Your viper crashed into the outer cyber-wall.';
        gameState.coyoteActive = false;
        gameState.coyoteReason = '';
        triggerGameOver(reason);
      } else {
        updateSnakeVisualPositions(0);
      }
    } else {
      const stepDuration = gameState.baseStepInterval / speedMultiplier;
      gameState.moveProgress += dt / stepDuration;
      while (gameState.moveProgress >= 1.0 && gameState.status === 'PLAYING' && !gameState.coyoteActive) {
        gameState.moveProgress -= 1.0;
        performGridStep();
      }
      updateSnakeVisualPositions(gameState.coyoteActive ? 0 : gameState.moveProgress);
    }
  } else {
    updateSnakeVisualPositions(1.0);
  }

  updateCamera(dt);
  renderer.render(scene, camera);

  if (hardwareProfile.isSoftwareGl) {
    afterSoftwareDraw(animateFrame);
  } else if (!isSdkLifecyclePaused) {
    activeRafId = requestAnimationFrame(animateFrame);
  }
}

// ==========================================
// INPUT & UI HANDLING
// ==========================================

function formatScoreNumber(value) {
  const clean = Math.max(0, Math.round(Number(value) || 0));
  return String(clean).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function updateHud() {
  if (dom.hudScore) dom.hudScore.textContent = formatScoreNumber(gameState.score);
  if (dom.hudBest) dom.hudBest.textContent = formatScoreNumber(gameState.bestScore);
  if (dom.hudLength) dom.hudLength.textContent = String(gameState.snake.length);
  if (dom.hudLevel) dom.hudLevel.textContent = String(gameState.level);

  const comboBadge = dom.comboBadge;
  const comboText = dom.hudCombo;
  if (comboBadge && comboText) {
    if (gameState.combo > 1 && gameState.comboTimer > 0) {
      comboBadge.classList.remove('hidden');
      comboBadge.classList.add('flex');
      comboText.textContent = `x${gameState.combo} COMBO`;
    } else {
      comboBadge.classList.add('hidden');
      comboBadge.classList.remove('flex');
    }
  }

  updateBoostBarHud();

  const powerupHud = dom.powerupHud;
  if (powerupHud) {
    const doubleSec = gameState.activeEffects.doubleScore > 0 ? Math.ceil(gameState.activeEffects.doubleScore) : 0;
    const magnetSec = gameState.activeEffects.magnet > 0 ? Math.ceil(gameState.activeEffects.magnet) : 0;
    const phaseSec = gameState.activeEffects.phase > 0 ? Math.ceil(gameState.activeEffects.phase) : 0;
    const signature = `${doubleSec}:${magnetSec}:${phaseSec}`;
    if (signature !== lastPowerupSignature) {
      lastPowerupSignature = signature;
      while (powerupHud.firstChild) {
        powerupHud.removeChild(powerupHud.firstChild);
      }
      if (doubleSec > 0) {
        const badge = document.createElement('span');
        badge.className = 'glass-pill rounded-xl px-2.5 py-1 text-[11px] font-bold text-amber-300 border-amber-400/40';
        badge.textContent = `2X ${doubleSec}s`;
        powerupHud.appendChild(badge);
      }
      if (magnetSec > 0) {
        const badge = document.createElement('span');
        badge.className = 'glass-pill rounded-xl px-2.5 py-1 text-[11px] font-bold text-cyan-300 border-cyan-400/40';
        badge.textContent = `MAG ${magnetSec}s`;
        powerupHud.appendChild(badge);
      }
      if (phaseSec > 0) {
        const badge = document.createElement('span');
        badge.className = 'glass-pill rounded-xl px-2.5 py-1 text-[11px] font-bold text-purple-300 border-purple-400/40';
        badge.textContent = `PHASE ${phaseSec}s`;
        powerupHud.appendChild(badge);
      }
    }
  }
}

function updateBoostBarHud() {
  const boostBar = dom.hudBoostBar;
  if (boostBar) {
    const pct = Math.round(gameState.boostEnergy);
    if (pct !== lastBoostPercent) {
      lastBoostPercent = pct;
      boostBar.style.width = `${pct}%`;
      if (boostBar.parentElement) {
        boostBar.parentElement.setAttribute('aria-valuenow', String(pct));
      }
    }
  }
}

function cycleCameraMode() {
  soundEngine.playUiClick();
  gameState.cameraIndex = (gameState.cameraIndex + 1) % cameraModes.length;
  if (dom.labelCamera) {
    dom.labelCamera.textContent = cameraModes[gameState.cameraIndex].label;
  }
}

function handleResize() {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height);
}

function handleDirectionInput(cardinal) {
  const camMode = cameraModes[gameState.cameraIndex].id;
  if (camMode === 'chase') {
    if (cardinal === 'LEFT') return queueRelativeTurn(true);
    if (cardinal === 'RIGHT') return queueRelativeTurn(false);
    return false;
  }
  if (cardinal === 'UP') return queueDirection(0, -1);
  if (cardinal === 'DOWN') return queueDirection(0, 1);
  if (cardinal === 'LEFT') return queueDirection(-1, 0);
  if (cardinal === 'RIGHT') return queueDirection(1, 0);
  return false;
}

// Perpendicular-biased swipe resolver that filters straight follow-throughs on chained turns.
function resolveForgivingSwipe(dx, dy, effectiveDir, camMode, turnCount, prevAngle) {
  const dist = Math.hypot(dx, dy);
  const minThreshold = camMode === 'chase' ? 16 : (turnCount === 0 ? 12 : 26);
  if (dist < minThreshold) return null;

  const currentAngle = Math.atan2(dy, dx);
  if (turnCount > 0 && prevAngle !== null) {
    let angleDiff = Math.abs(currentAngle - prevAngle);
    if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
    if (angleDiff < (42 * Math.PI) / 180) {
      return null;
    }
  }

  const perpBias = turnCount === 0 ? 2.8 : 1.35;
  const minPerpPx = turnCount === 0 ? 6.5 : 14;

  if (camMode === 'chase') {
    if (Math.abs(dx) >= minPerpPx && Math.abs(dx) * perpBias >= Math.abs(dy)) {
      return dx > 0 ? 'RIGHT' : 'LEFT';
    }
    return null;
  }

  if (effectiveDir.z !== 0 && effectiveDir.x === 0) {
    if (Math.abs(dx) >= minPerpPx && Math.abs(dx) * perpBias >= Math.abs(dy)) {
      return dx > 0 ? 'RIGHT' : 'LEFT';
    }
    return null;
  }

  if (effectiveDir.x !== 0 && effectiveDir.z === 0) {
    if (Math.abs(dy) >= minPerpPx && Math.abs(dy) * perpBias >= Math.abs(dx)) {
      return dy > 0 ? 'DOWN' : 'UP';
    }
    return null;
  }

  return Math.abs(dx) >= Math.abs(dy)
    ? (dx > 0 ? 'RIGHT' : 'LEFT')
    : (dy > 0 ? 'DOWN' : 'UP');
}

function beginSwipe(clientX, clientY) {
  soundEngine.unlock();
  if (gameState.status !== 'PLAYING') return;
  swipeStartX = clientX;
  swipeStartY = clientY;
  swipeTurnCount = 0;
  lastSwipeAngle = null;
}

function moveSwipe(clientX, clientY) {
  if (swipeStartX === null || swipeStartY === null || gameState.status !== 'PLAYING') return;
  const dx = clientX - swipeStartX;
  const dy = clientY - swipeStartY;
  const camMode = cameraModes[gameState.cameraIndex].id;
  const effectiveDir = (!gameState.coyoteActive && gameState.inputQueue.length > 0)
    ? gameState.inputQueue[gameState.inputQueue.length - 1]
    : gameState.dir;

  const cardinal = resolveForgivingSwipe(dx, dy, effectiveDir, camMode, swipeTurnCount, lastSwipeAngle);
  if (!cardinal) return;

  const accepted = handleDirectionInput(cardinal);
  if (accepted) {
    if (camMode === 'chase') {
      swipeStartX = null;
      swipeStartY = null;
    } else {
      swipeStartX = clientX;
      swipeStartY = clientY;
      swipeTurnCount += 1;
      lastSwipeAngle = Math.atan2(dy, dx);
    }
  }
}

function clearTouchBoostTimer() {
  if (touchBoostTimerId !== null) {
    clearTimeout(touchBoostTimerId);
    touchBoostTimerId = null;
  }
}

function activateTouchBoost() {
  clearTouchBoostTimer();
  if (gameState.status !== 'PLAYING') return;
  if (!gameState.isBoosting && gameState.boostEnergy > 8) {
    gameState.isBoosting = true;
    soundEngine.playBoost();
    syncSnakeMeshes();
  }
}

function stopTouchBoost() {
  clearTouchBoostTimer();
  if (gameState.isBoosting) {
    gameState.isBoosting = false;
    syncSnakeMeshes();
  }
}

function scheduleTouchHoldBoost() {
  clearTouchBoostTimer();
  if (gameState.status !== 'PLAYING') return;
  touchBoostTimerId = setTimeout(() => {
    touchBoostTimerId = null;
    activateTouchBoost();
  }, touchHoldBoostDelayMs);
}

function endSwipe() {
  swipeStartX = null;
  swipeStartY = null;
  swipeTurnCount = 0;
  lastSwipeAngle = null;
}

for (let i = 0; i < audioUnlockEvents.length; i++) {
  window.addEventListener(audioUnlockEvents[i], () => {
    soundEngine.unlock();
  }, { capture: true, passive: true });
}

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  if (gameState.status === 'PLAYING') pauseGame();
}, false);

canvas.addEventListener('webglcontextrestored', () => {
  applyPerformanceTier();
  rebuildArenaBorders();
  syncSnakeMeshes();
}, false);

window.addEventListener('keydown', (e) => {
  const code = e.code;

  if (e.key === 'Escape' || code === 'Escape') {
    if (gameState.status === 'PAUSED') {
      resumeGame();
    } else if (gameState.status === 'MENU') {
      startGame();
    } else if (gameState.status === 'GAMEOVER') {
      openMainMenu();
    } else if (gameState.status === 'PLAYING') {
      pauseGame();
    }
    return;
  }

  const activeEl = document.activeElement;
  const isInteractiveFocused = Boolean(
    activeEl &&
    activeEl !== document.body &&
    activeEl !== dom.canvas &&
    (activeEl.tagName === 'BUTTON' || activeEl.getAttribute('role') === 'button')
  );

  if (code === 'Enter' || code === 'Space') {
    if (isInteractiveFocused && (gameState.status !== 'PLAYING' || (activeEl.closest && activeEl.closest('header')))) {
      e.preventDefault();
      activeEl.click();
      return;
    }
    if (gameState.status === 'MENU' || gameState.status === 'GAMEOVER') {
      e.preventDefault();
      startGame();
      return;
    }
    if (gameState.status === 'PAUSED') {
      e.preventDefault();
      resumeGame();
      return;
    }
  }

  if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') {
    e.preventDefault();
  }

  if (code === 'KeyP') {
    if (gameState.status === 'PLAYING') pauseGame();
    else if (gameState.status === 'PAUSED') resumeGame();
    return;
  }
  if (code === 'KeyC') {
    cycleCameraMode();
    return;
  }
  if (code === 'KeyM') {
    soundEngine.toggleMute();
    return;
  }
  if (code === 'KeyB') {
    soundEngine.toggleBgm();
    return;
  }

  if (gameState.status !== 'PLAYING') return;

  if (code === 'ArrowUp' || code === 'KeyW') handleDirectionInput('UP');
  else if (code === 'ArrowDown' || code === 'KeyS') handleDirectionInput('DOWN');
  else if (code === 'ArrowLeft' || code === 'KeyA') handleDirectionInput('LEFT');
  else if (code === 'ArrowRight' || code === 'KeyD') handleDirectionInput('RIGHT');
  else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
    if (!gameState.isBoosting && gameState.boostEnergy > 8) {
      gameState.isBoosting = true;
      soundEngine.playBoost();
      syncSnakeMeshes();
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    gameState.isBoosting = false;
    syncSnakeMeshes();
  }
});

window.addEventListener('blur', () => {
  stopTouchBoost();
});

function onTouchRelease(e) {
  if (e && e.target && e.target.closest && e.target.closest('button')) return;
  if (gameState.status === 'PLAYING' && e && e.cancelable) {
    e.preventDefault();
  }
  stopTouchBoost();
  if (!e || !e.touches || e.touches.length === 0) {
    endSwipe();
  }
}

window.addEventListener('touchstart', (e) => {
  if (e.target && e.target.closest && e.target.closest('button')) return;
  if (gameState.status === 'PLAYING' && e.cancelable) {
    e.preventDefault();
  }
  if (e.touches && e.touches.length > 0) {
    if (e.touches.length >= 2) {
      activateTouchBoost();
    } else {
      beginSwipe(e.touches[0].clientX, e.touches[0].clientY);
      scheduleTouchHoldBoost();
    }
  }
}, { passive: false });

window.addEventListener('touchmove', (e) => {
  if (e.target && e.target.closest && e.target.closest('.modal-card') && gameState.status !== 'PLAYING') return;
  if (e.cancelable) {
    e.preventDefault();
  }
  if (e.touches && e.touches.length > 0) {
    if (e.touches.length >= 2) {
      activateTouchBoost();
    }
    moveSwipe(e.touches[0].clientX, e.touches[0].clientY);
  }
}, { passive: false });

window.addEventListener('touchend', onTouchRelease, { passive: false });
window.addEventListener('touchcancel', onTouchRelease, { passive: false });
window.addEventListener('wheel', () => {}, { passive: true });

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') return;
  beginSwipe(e.clientX, e.clientY);
}, { passive: true });

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  moveSwipe(e.clientX, e.clientY);
}, { passive: true });

window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') return;
  endSwipe();
}, { passive: true });

function bindInstantButton(btn, handler) {
  if (!btn) return;
  let lastTouchTime = 0;
  btn.addEventListener('touchstart', (e) => {
    lastTouchTime = performance.now();
    handler(e);
  }, { passive: true });
  btn.addEventListener('click', (e) => {
    if (performance.now() - lastTouchTime < 420) return;
    handler(e);
  });
}

bindInstantButton(dom.btnStartGame, startGame);
bindInstantButton(dom.btnPause, () => {
  if (gameState.status === 'PLAYING') pauseGame();
  else if (gameState.status === 'PAUSED') resumeGame();
});
bindInstantButton(dom.btnResume, resumeGame);
bindInstantButton(dom.btnRestartPause, startGame);
bindInstantButton(dom.btnMenuPause, openMainMenu);
bindInstantButton(dom.btnPlayAgain, startGame);
bindInstantButton(dom.btnGoMenu, openMainMenu);
bindInstantButton(dom.btnRewardedAd, triggerRewardedBoostAd);
bindInstantButton(dom.btnCamera, cycleCameraMode);
bindInstantButton(dom.btnMute, () => soundEngine.toggleMute());
bindInstantButton(dom.btnBgm, () => soundEngine.toggleBgm());

dom.modeBtns.forEach((btn) => {
  bindInstantButton(btn, () => {
    soundEngine.playUiClick();
    gameState.mode = btn.getAttribute('data-mode') || 'classic';
    dom.modeBtns.forEach((otherBtn) => {
      const active = otherBtn === btn;
      otherBtn.setAttribute('aria-pressed', String(active));
      otherBtn.className = active
        ? 'mode-btn neon-btn rounded-2xl p-2.5 border text-left transition-all bg-cyan-500/20 border-cyan-400 text-white'
        : 'mode-btn neon-btn rounded-2xl p-2.5 border text-left transition-all bg-slate-800/60 border-slate-700/80 text-slate-300 hover:border-slate-500';
    });
    resetMatchState();
  });
});

window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', handleResize);

// ==========================================
// YOUTUBE PLAYABLES SDK LIFECYCLE
// ==========================================

function ensurePlayablesSdkFallback() {
  if (typeof window.ytgame === 'undefined' || !window.ytgame) {
    window.ytgame = {};
  }
  const yt = window.ytgame;
  if (!yt.game) yt.game = {};
  if (!yt.engagement) yt.engagement = {};
  if (!yt.system) yt.system = {};
  if (!yt.ads) yt.ads = {};

  let mockCloudData = '';
  let mockAudioEnabled = true;
  const audioListeners = [];
  const pauseListeners = [];
  const resumeListeners = [];

  if (typeof yt.game.firstFrameReady !== 'function') {
    yt.game.firstFrameReady = () => {};
  }

  if (typeof yt.game.gameReady !== 'function') {
    yt.game.gameReady = () => {};
  }

  if (typeof yt.game.loadData !== 'function') {
    yt.game.loadData = () => Promise.resolve(mockCloudData);
  }

  if (typeof yt.game.saveData !== 'function') {
    yt.game.saveData = (dataStr) => {
      mockCloudData = String(dataStr || '');
      return Promise.resolve();
    };
  }

  if (typeof yt.engagement.sendScore !== 'function') {
    yt.engagement.sendScore = () => Promise.resolve();
  }

  if (typeof yt.system.isAudioEnabled !== 'function') {
    yt.system.isAudioEnabled = () => Promise.resolve(mockAudioEnabled);
  }

  if (typeof yt.system.onAudioEnabledChange !== 'function') {
    yt.system.onAudioEnabledChange = (cb) => {
      if (typeof cb === 'function') audioListeners.push(cb);
    };
  }

  if (typeof yt.system.onPause !== 'function') {
    yt.system.onPause = (cb) => {
      if (typeof cb === 'function') pauseListeners.push(cb);
    };
  }

  if (typeof yt.system.onResume !== 'function') {
    yt.system.onResume = (cb) => {
      if (typeof cb === 'function') resumeListeners.push(cb);
    };
  }

  if (typeof yt.system.getLanguage !== 'function') {
    yt.system.getLanguage = () => Promise.resolve(defaultLanguage);
  }
}

ensurePlayablesSdkFallback();

function normalizeLanguageCode(rawLang) {
  if (typeof rawLang !== 'string') return defaultLanguage;
  const cleaned = rawLang.trim().toLowerCase();
  if (!cleaned) return defaultLanguage;
  const primaryCode = cleaned.split(/[-_]/)[0];
  return supportedLanguages.includes(primaryCode) ? primaryCode : defaultLanguage;
}

function initGameLanguage() {
  let resolvedLang = defaultLanguage;
  try {
    const userLang = (window.ytgame && ytgame.system && typeof ytgame.system.getLanguage === 'function')
      ? ytgame.system.getLanguage()
      : defaultLanguage;

    if (userLang && typeof userLang.then === 'function') {
      userLang
        .then((asyncLang) => {
          const finalLang = normalizeLanguageCode(asyncLang);
          gameState.language = finalLang;
          ytPlayablesBridge.language = finalLang;
          if (document && document.documentElement) {
            document.documentElement.setAttribute('lang', finalLang);
          }
        })
        .catch(() => {
          gameState.language = defaultLanguage;
          ytPlayablesBridge.language = defaultLanguage;
          if (document && document.documentElement) {
            document.documentElement.setAttribute('lang', defaultLanguage);
          }
        });
    } else {
      resolvedLang = normalizeLanguageCode(userLang);
    }
  } catch (_) {
    resolvedLang = defaultLanguage;
  }

  gameState.language = resolvedLang;
  ytPlayablesBridge.language = resolvedLang;
  if (document && document.documentElement) {
    document.documentElement.setAttribute('lang', resolvedLang);
  }
  return resolvedLang;
}

function withFastSdkTimeout(promiseLike, timeoutMs, fallbackValue) {
  let timerId = null;
  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(() => resolve(fallbackValue), timeoutMs);
  });
  return Promise.race([
    Promise.resolve(promiseLike).catch(() => fallbackValue),
    timeoutPromise
  ]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

// YouTube Playables SDK bridge for boot ready signals, cloud saves, audio master mute, lifecycle pause/resume, and ads.
const ytPlayablesBridge = {
  isNativeSdk: false,
  isCloudDataLoaded: false,
  language: defaultLanguage,
  firstFrameSent: false,
  gameReadySent: false,
  isAdPlaying: false,
  interstitialAdCount: 0,
  rewardedAdCount: 0,
  lastSavedPayload: '',
  lastSentScore: 0,
  cloudState: {
    bestScore: 0,
    v: 1,
    scores: { classic: 0, portal: 0, rush: 0 }
  },

  getLanguage() {
    return initGameLanguage();
  },

  parseCloudPayload(raw) {
    if (!raw || typeof raw !== 'string' || raw.length > maxSaveBytes || raw.length > softLimitSaveBytes) return;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      if (typeof parsed.bestScore === 'number' && parsed.bestScore > 0) {
        const topBest = Math.round(parsed.bestScore);
        this.cloudState.bestScore = Math.max(this.cloudState.bestScore || 0, topBest);
        this.cloudState.scores.classic = Math.max(this.cloudState.scores.classic || 0, topBest);
      }
      if (parsed.scores && typeof parsed.scores === 'object') {
        for (let i = 0; i < modeKeys.length; i++) {
          const mode = modeKeys[i];
          const cloudVal = Math.max(0, Math.round(Number(parsed.scores[mode]) || 0));
          const merged = Math.max(this.cloudState.scores[mode] || 0, cloudVal);
          this.cloudState.scores[mode] = merged;
          if (merged > this.cloudState.bestScore) {
            this.cloudState.bestScore = merged;
          }
        }
      }
    } catch (_) {}
  },

  async init() {
    ensurePlayablesSdkFallback();
    initGameLanguage();
    if (typeof window.ytgame !== 'undefined' && window.ytgame) {
      this.isNativeSdk = Boolean(ytgame.IN_PLAYABLES_ENV);
      try {
        const rawLang = (ytgame.system && typeof ytgame.system.getLanguage === 'function')
          ? ytgame.system.getLanguage()
          : defaultLanguage;
        const resolvedLang = await withFastSdkTimeout(rawLang, 1200, defaultLanguage);
        const finalLang = normalizeLanguageCode(resolvedLang);
        this.language = finalLang;
        gameState.language = finalLang;
        if (document && document.documentElement) {
          document.documentElement.setAttribute('lang', finalLang);
        }
      } catch (_) {
        this.language = defaultLanguage;
        gameState.language = defaultLanguage;
      }

      try {
        const onAudioChange = (isAudioEnabled) => {
          soundEngine.setYoutubeAudioEnabled(isAudioEnabled);
        };
        if (ytgame.system && typeof ytgame.system.onAudioEnabledChange === 'function') {
          ytgame.system.onAudioEnabledChange(onAudioChange);
        }

        if (ytgame.system && typeof ytgame.system.isAudioEnabled === 'function') {
          Promise.resolve(ytgame.system.isAudioEnabled())
            .then((enabled) => {
              if (typeof enabled === 'boolean') soundEngine.setYoutubeAudioEnabled(enabled);
            })
            .catch(() => {});
        }

        const handleSdkPause = () => {
          handleSdkLifecyclePause();
        };
        if (ytgame.system && typeof ytgame.system.onPause === 'function') {
          ytgame.system.onPause(handleSdkPause);
        }

        const handleSdkResume = () => {
          handleSdkLifecycleResume();
        };
        if (ytgame.system && typeof ytgame.system.onResume === 'function') {
          ytgame.system.onResume(handleSdkResume);
        }

        if (window.ytgame && ytgame.IN_PLAYABLES_ENV) {
          try {
            const raw = await ytgame.game.loadData();
            this.parseCloudPayload(raw);
          } catch (_) {
          } finally {
            isCloudDataLoaded = true;
            this.isCloudDataLoaded = true;
          }
          gameState.bestScore = Math.max(gameState.bestScore, this.loadBestScore(gameState.mode));
          updateHud();
        } else if (ytgame.game && typeof ytgame.game.loadData === 'function') {
          try {
            const raw = await ytgame.game.loadData();
            this.parseCloudPayload(raw);
          } catch (_) {
          } finally {
            isCloudDataLoaded = true;
            this.isCloudDataLoaded = true;
          }
          gameState.bestScore = Math.max(gameState.bestScore, this.loadBestScore(gameState.mode));
          updateHud();
        } else {
          isCloudDataLoaded = true;
          this.isCloudDataLoaded = true;
        }
      } catch (_) {
        isCloudDataLoaded = true;
        this.isCloudDataLoaded = true;
      }
    } else {
      isCloudDataLoaded = true;
      this.isCloudDataLoaded = true;
    }
  },

  notifyFirstFrame() {
    if (this.firstFrameSent) return;
    this.firstFrameSent = true;
    if (typeof window.ytgame !== 'undefined' && window.ytgame) {
      try {
        if (ytgame.game && typeof ytgame.game.firstFrameReady === 'function') {
          ytgame.game.firstFrameReady();
        }
      } catch (_) {}
    }
  },

  notifyGameReady() {
    this.notifyFirstFrame();
    if (this.gameReadySent) return;
    this.gameReadySent = true;
    if (typeof window.ytgame !== 'undefined' && window.ytgame) {
      try {
        if (ytgame.game && typeof ytgame.game.gameReady === 'function') {
          ytgame.game.gameReady();
        }
      } catch (_) {}
    }
  },

  sendScore(score) {
    const cleanScore = Math.max(0, Math.round(score));
    this.lastSentScore = cleanScore;
    if (typeof window.ytgame !== 'undefined' && window.ytgame) {
      try {
        if (ytgame.engagement && typeof ytgame.engagement.sendScore === 'function') {
          ytgame.engagement.sendScore({ value: cleanScore });
        }
      } catch (_) {}
    }
  },

  saveCloudData() {
    if (!isCloudDataLoaded) return;
    if (typeof window.ytgame !== 'undefined' && window.ytgame) {
      try {
        const minimalPayload = {
          bestScore: Math.max(0, Math.round(Number(this.cloudState.bestScore) || 0)),
          v: 1,
          scores: {
            classic: Math.max(0, Math.round(Number(this.cloudState.scores.classic) || 0)),
            portal: Math.max(0, Math.round(Number(this.cloudState.scores.portal) || 0)),
            rush: Math.max(0, Math.round(Number(this.cloudState.scores.rush) || 0))
          }
        };
        const dataString = JSON.stringify(minimalPayload);
        const byteLength = utf8Encoder ? utf8Encoder.encode(dataString).length : dataString.length;
        if (byteLength <= maxSaveBytes && byteLength < softLimitSaveBytes && byteLength < hardLimitSaveBytes) {
          this.lastSavedPayload = dataString;
          if (ytgame.game && typeof ytgame.game.saveData === 'function') {
            ytgame.game.saveData(dataString);
          }
        }
      } catch (_) {}
    }
  },

  saveBestScore(mode, score) {
    const cleanScore = Math.max(0, Math.round(score));
    this.cloudState.scores[mode] = Math.max(this.cloudState.scores[mode] || 0, cleanScore);
    this.cloudState.bestScore = Math.max(
      this.cloudState.bestScore || 0,
      this.cloudState.scores.classic || 0,
      this.cloudState.scores.portal || 0,
      this.cloudState.scores.rush || 0,
      cleanScore
    );
    this.saveCloudData();
  },

  loadBestScore(mode) {
    return Math.max(this.cloudState.scores[mode] || 0, mode === 'classic' ? (this.cloudState.bestScore || 0) : 0);
  },

  async requestInterstitialAd(onComplete) {
    const finish = () => {
      if (this.isAdPlaying) {
        this.isAdPlaying = false;
        handleSdkLifecycleResume();
      }
      if (typeof onComplete === 'function') onComplete();
    };

    if (window.ytgame && ytgame.ads && typeof ytgame.ads.requestInterstitialAd === 'function') {
      try {
        this.isAdPlaying = true;
        this.interstitialAdCount += 1;
        handleSdkLifecyclePause();
        await ytgame.ads.requestInterstitialAd();
        finish();
        return true;
      } catch (_) {
        finish();
        return false;
      }
    }

    if (typeof onComplete === 'function') onComplete();
    return false;
  },

  async requestRewardedAd(onReward, onDismiss) {
    const finish = (granted) => {
      if (this.isAdPlaying) {
        this.isAdPlaying = false;
        handleSdkLifecycleResume();
      }
      if (granted && typeof onReward === 'function') {
        onReward();
      } else if (!granted && typeof onDismiss === 'function') {
        onDismiss();
      }
    };

    const isPlayablesEnv = Boolean(window.ytgame && ytgame.IN_PLAYABLES_ENV);
    const isLocalDebug = Boolean(window.__SNAKE_LOCAL_DEBUG_ADS === true);
    if ((!isPlayablesEnv && !isLocalDebug) || !window.ytgame || !ytgame.ads || typeof ytgame.ads.requestRewardedAd !== 'function') {
      if (typeof onDismiss === 'function') onDismiss();
      return false;
    }

    try {
      this.isAdPlaying = true;
      this.rewardedAdCount += 1;
      handleSdkLifecyclePause();
      const granted = await ytgame.ads.requestRewardedAd('revive_snake') === true;
      finish(granted);
      return granted;
    } catch (_) {
      finish(false);
      return false;
    }
  }
};

function handleSdkLifecyclePause() {
  isSdkLifecyclePaused = true;
  if (activeRafId !== null) {
    cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }
  if (softwareTimerId !== null) {
    clearTimeout(softwareTimerId);
    softwareTimerId = null;
  }
  gameState.isBoosting = false;
  soundEngine.suspendForLifecycle();
  if (gameState.score > gameState.bestScore) {
    gameState.bestScore = gameState.score;
  }
  ytPlayablesBridge.saveBestScore(gameState.mode, gameState.bestScore);
  if (gameState.status === 'PLAYING') {
    gameState.status = 'PAUSED';
  }
  if (dom.modalPause && gameState.status === 'PAUSED') {
    dom.modalPause.classList.remove('hidden');
    dom.modalPause.setAttribute('aria-hidden', 'false');
    if (dom.modalMenu) {
      dom.modalMenu.classList.add('hidden');
      dom.modalMenu.setAttribute('aria-hidden', 'true');
    }
    if (dom.modalGameover) {
      dom.modalGameover.classList.add('hidden');
      dom.modalGameover.setAttribute('aria-hidden', 'true');
    }
  }
}

function handleSdkLifecycleResume() {
  isSdkLifecyclePaused = false;
  lastFrameTime = performance.now();
  soundEngine.resumeFromLifecycle();
  if (activeRafId === null && softwareTimerId === null) {
    activeRafId = requestAnimationFrame(animateFrame);
  }
}

function triggerRewardedBoostAd() {
  if (gameState.status !== 'GAMEOVER' && gameState.status !== 'PAUSED') {
    return Promise.resolve(false);
  }
  if (
    window.ytgame &&
    (ytgame.IN_PLAYABLES_ENV || window.__SNAKE_LOCAL_DEBUG_ADS === true) &&
    ytgame.ads &&
    typeof ytgame.ads.requestRewardedAd === 'function'
  ) {
    return ytPlayablesBridge.requestRewardedAd(() => {
      startGame();
      gameState.activeEffects.doubleScore = 8;
      gameState.boostEnergy = 100;
      updateHud();
    });
  }
  return Promise.resolve(false);
}

async function initSnakeGame() {
  if (isGameInitialized) return;
  isGameInitialized = true;
  ytPlayablesBridge.notifyFirstFrame();
  applyPerformanceTier();
  resetMatchState();
  handleResize();
  updateCamera(0.016);
  renderer.render(scene, camera);
  if (!isSdkLifecyclePaused && activeRafId === null) {
    activeRafId = requestAnimationFrame(animateFrame);
  }
  await ytPlayablesBridge.init();
  gameState.bestScore = ytPlayablesBridge.loadBestScore(gameState.mode);
  updateHud();
  soundEngine.updateAudioHud();
  ytPlayablesBridge.notifyGameReady();
}

window.ytPlayablesBridge = ytPlayablesBridge;
window.YTPlayablesBridge = ytPlayablesBridge;
window.soundEngine = soundEngine;
window.hardwareProfile = hardwareProfile;
window.HardwareProfile = hardwareProfile;
window.gameState = gameState;
window.GameState = gameState;
window.startGame = startGame;
window.pauseGame = pauseGame;
window.resumeGame = resumeGame;
window.spawnFood = spawnFood;
window.initSnakeGame = initSnakeGame;
window.initGameLanguage = initGameLanguage;
window.triggerGameOver = triggerGameOver;
window.triggerRewardedBoostAd = triggerRewardedBoostAd;
window.handleSdkLifecyclePause = handleSdkLifecyclePause;
window.handleSdkLifecycleResume = handleSdkLifecycleResume;

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  initSnakeGame();
} else {
  window.addEventListener('DOMContentLoaded', initSnakeGame, { once: true });
  window.addEventListener('load', initSnakeGame, { once: true });
}
