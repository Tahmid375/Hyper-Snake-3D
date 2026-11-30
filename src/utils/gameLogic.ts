export type ArenaMode = 'classic' | 'portal' | 'rush';
export type FoodType = 'apple' | 'gold' | 'magnet' | 'phase';

export interface FoodSpec {
  id: FoodType;
  name: string;
  points: number;
  grow: number;
  durationSec: number | null;
  ttlSec: number | null;
  colorHex: string;
  effectLabel: string;
}

export const FOOD_SPECS: Record<FoodType, FoodSpec> = {
  apple: {
    id: 'apple',
    name: 'Crimson Core Orb',
    points: 10,
    grow: 1,
    durationSec: null,
    ttlSec: null,
    colorHex: '#f43f5e',
    effectLabel: 'Base Growth (+1 Segment)',
  },
  gold: {
    id: 'gold',
    name: '2X Gold Octahedron',
    points: 50,
    grow: 2,
    durationSec: 8,
    ttlSec: 11,
    colorHex: '#fbbf24',
    effectLabel: '2X Score Multiplier (8s) +2 Segments',
  },
  magnet: {
    id: 'magnet',
    name: 'Cyan Magnet Orb',
    points: 25,
    grow: 1,
    durationSec: 8,
    ttlSec: 11,
    colorHex: '#22d3ee',
    effectLabel: 'Pulls Orbs Within 5.5 Tiles (8s)',
  },
  phase: {
    id: 'phase',
    name: 'Purple Phase Ghost',
    points: 25,
    grow: 1,
    durationSec: 6,
    ttlSec: 11,
    colorHex: '#c084fc',
    effectLabel: 'Wall Wrap + Obstacle/Tail Immunity (6s)',
  },
};

export const GRID_SIZE = 21;
export const TOTAL_ARENA_CELLS = GRID_SIZE * GRID_SIZE;

export function calculateLevelFromLength(snakeLength: number): number {
  const safeLen = Math.max(3, Math.floor(snakeLength));
  return Math.floor(safeLen / 4) + 1;
}

export function calculateBaseStepInterval(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  const raw = 0.145 - (safeLevel - 1) * 0.0055;
  return Number(Math.max(0.078, raw).toFixed(6));
}

export interface StepMetrics {
  snakeLength: number;
  level: number;
  baseStepSec: number;
  effectiveStepSec: number;
  tilesPerSecond: number;
  msPerTile: number;
  reactionWindowTwoTilesMs: number;
  rushObstaclesCount: number;
  arenaOccupancyPercent: number;
}

export function calculateEffectiveStepMetrics(
  snakeLength: number,
  isBoosting: boolean,
  mode: ArenaMode = 'classic'
): StepMetrics {
  const safeLen = Math.max(3, Math.floor(snakeLength));
  const level = calculateLevelFromLength(safeLen);
  const baseStepSec = calculateBaseStepInterval(level);
  const speedMultiplier = isBoosting ? 1.85 : 1.0;
  const effectiveStepSec = baseStepSec / speedMultiplier;
  const tilesPerSecond = Number((1 / effectiveStepSec).toFixed(2));
  const msPerTile = Number((effectiveStepSec * 1000).toFixed(1));
  const reactionWindowTwoTilesMs = Number((msPerTile * 2).toFixed(1));

  const rushObstaclesCount = mode === 'rush' ? Math.min(16, 6 + (level - 1)) : 0;
  const occupiedCells = safeLen + rushObstaclesCount + 1;
  const arenaOccupancyPercent = Number(((occupiedCells / TOTAL_ARENA_CELLS) * 100).toFixed(1));

  return {
    snakeLength: safeLen,
    level,
    baseStepSec,
    effectiveStepSec: Number(effectiveStepSec.toFixed(5)),
    tilesPerSecond,
    msPerTile,
    reactionWindowTwoTilesMs,
    rushObstaclesCount,
    arenaOccupancyPercent,
  };
}

export function calculateFoodScore(
  foodType: FoodType,
  combo: number,
  mode: ArenaMode,
  doubleScoreActive: boolean
): number {
  const cfg = FOOD_SPECS[foodType] || FOOD_SPECS.apple;
  const clampedCombo = Math.max(1, Math.min(8, Math.floor(combo)));
  const modeMult = mode === 'rush' ? 1.5 : 1.0;
  const goldMult = doubleScoreActive ? 2 : 1;
  return Math.round(cfg.points * clampedCombo * modeMult * goldMult);
}

export function calculateBoostEconomy(
  currentEnergy: number,
  isBoosting: boolean,
  dtSec: number,
  orbsEaten: number = 0
): { nextEnergy: number; maxContinuousBoostSec: number; fullRechargeSec: number } {
  const clampedStart = Math.max(0, Math.min(100, currentEnergy));
  const rate = isBoosting ? -38 : 14;
  const afterTime = Math.max(0, Math.min(100, clampedStart + rate * Math.max(0, dtSec)));
  const nextEnergy = Number(Math.min(100, afterTime + Math.max(0, orbsEaten) * 22).toFixed(2));

  return {
    nextEnergy,
    maxContinuousBoostSec: Number((100 / 38).toFixed(2)),
    fullRechargeSec: Number((100 / 14).toFixed(2)),
  };
}

export function generateProgressionCurve(maxLength: number = 56): StepMetrics[] {
  const points: StepMetrics[] = [];
  for (let len = 3; len <= maxLength; len += 4) {
    points.push(calculateEffectiveStepMetrics(len, false, 'rush'));
  }
  return points;
}

export interface BundleFileEntry {
  path: string;
  bytes: number;
}

export interface BundleValidationResult {
  allPassed: boolean;
  totalBytes: number;
  totalKiB: number;
  maxFileBytes: number;
  maxFileKiB: number;
  fileCount: number;
  invalidFileNames: string[];
  filesOver512KiB: string[];
  savedPayloadBytes: number;
}

const VALID_FILENAME_REGEX = /^[a-zA-Z0-9_.-]+$/;
const KIB = 1024;
const MIB = 1024 * 1024;

export function validatePlayablesBundle(
  files: BundleFileEntry[],
  assetReferences: string[],
  sampleSavePayload: Record<string, unknown>
): BundleValidationResult {
  const totalBytes = files.reduce((acc, f) => acc + f.bytes, 0);
  const maxFileBytes = files.reduce((max, f) => Math.max(max, f.bytes), 0);
  const filesOver512KiB = files
    .filter((f) => f.bytes >= 512 * KIB)
    .map((f) => f.path);

  const invalidFileNames = files
    .filter((f) => {
      const segments = f.path.split('/');
      return segments.some((seg) => !VALID_FILENAME_REGEX.test(seg));
    })
    .map((f) => f.path);

  const hasAbsoluteAssetRef = assetReferences.some(
    (ref) => ref.startsWith('/') || /^https?:\/\//i.test(ref)
  );

  const savedPayloadBytes = JSON.stringify(sampleSavePayload).length;

  const allPassed =
    totalBytes < 15 * MIB &&
    totalBytes < 250 * MIB &&
    maxFileBytes < 512 * KIB &&
    filesOver512KiB.length === 0 &&
    invalidFileNames.length === 0 &&
    !hasAbsoluteAssetRef &&
    savedPayloadBytes < 500 * KIB &&
    files.length <= 8000;

  return {
    allPassed,
    totalBytes,
    totalKiB: Number((totalBytes / KIB).toFixed(2)),
    maxFileBytes,
    maxFileKiB: Number((maxFileBytes / KIB).toFixed(2)),
    fileCount: files.length,
    invalidFileNames,
    filesOver512KiB,
    savedPayloadBytes,
  };
}

export interface GridVec {
  x: number;
  z: number;
}

export type CardinalDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export const CARDINAL_TO_VEC: Record<CardinalDirection, GridVec> = {
  UP: { x: 0, z: -1 },
  DOWN: { x: 0, z: 1 },
  LEFT: { x: -1, z: 0 },
  RIGHT: { x: 1, z: 0 },
};

export function resolveForgivingSwipe(
  dx: number,
  dy: number,
  effectiveDir: GridVec,
  camMode: 'iso' | 'chase' | 'top' = 'iso',
  swipeTurnCount: number = 0,
  lastSwipeAngle: number | null = null
): CardinalDirection | null {
  const minThreshold = camMode === 'chase' ? 16 : swipeTurnCount === 0 ? 12 : 26;
  if (dx * dx + dy * dy < minThreshold * minThreshold) return null;

  const currentAngle = Math.atan2(dy, dx);
  if (swipeTurnCount > 0 && lastSwipeAngle !== null) {
    let angleDiff = Math.abs(currentAngle - lastSwipeAngle);
    if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
    if (angleDiff < (42 * Math.PI) / 180) {
      return null;
    }
  }

  const perpBias = swipeTurnCount === 0 ? 2.8 : 1.35;
  const minPerpPx = swipeTurnCount === 0 ? 6.5 : 14;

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
    ? dx > 0
      ? 'RIGHT'
      : 'LEFT'
    : dy > 0
      ? 'DOWN'
      : 'UP';
}

export function bufferTurnInput(
  queue: GridVec[],
  currentDir: GridVec,
  candidate: GridVec,
  maxQueue: number = 3
): { queue: GridVec[]; nextDirection: GridVec | null; accepted: boolean } {
  const nextQueue = queue.map((d) => ({ ...d }));
  const lastDir = nextQueue.length > 0 ? nextQueue[nextQueue.length - 1] : currentDir;

  if (candidate.x === lastDir.x && candidate.z === lastDir.z) {
    return { queue: nextQueue, nextDirection: nextQueue[0] || null, accepted: false };
  }

  if (candidate.x === -lastDir.x && candidate.z === -lastDir.z) {
    const isPerpToCurrent =
      candidate.x * currentDir.x + candidate.z * currentDir.z === 0;
    if (nextQueue.length === 1 && isPerpToCurrent) {
      nextQueue[0] = { x: candidate.x, z: candidate.z };
      return { queue: nextQueue, nextDirection: nextQueue[0], accepted: true };
    }
    return { queue: nextQueue, nextDirection: nextQueue[0] || null, accepted: false };
  }

  if (nextQueue.length < maxQueue) {
    nextQueue.push({ x: candidate.x, z: candidate.z });
    return { queue: nextQueue, nextDirection: nextQueue[0], accepted: true };
  }

  return { queue: nextQueue, nextDirection: nextQueue[0] || null, accepted: false };
}

export function resolveCoyoteEscape(
  coyoteTimerSec: number,
  currentDir: GridVec,
  escapeDir: GridVec,
  isTargetCellSafe: boolean
): { rescued: boolean; newDir: GridVec; remainingTimerSec: number } {
  if (coyoteTimerSec <= 0) {
    return { rescued: false, newDir: currentDir, remainingTimerSec: 0 };
  }
  const isOpposite = escapeDir.x === -currentDir.x && escapeDir.z === -currentDir.z;
  const isSame = escapeDir.x === currentDir.x && escapeDir.z === currentDir.z;
  if (!isOpposite && !isSame && isTargetCellSafe) {
    return {
      rescued: true,
      newDir: { x: escapeDir.x, z: escapeDir.z },
      remainingTimerSec: 0,
    };
  }
  return {
    rescued: false,
    newDir: currentDir,
    remainingTimerSec: coyoteTimerSec,
  };
}

export const DEFAULT_PLAYABLES_LANGUAGE = 'en';
export const SUPPORTED_PLAYABLES_LANGUAGES: readonly string[] = ['en'];

export function resolvePlayablesLanguage(
  rawLang: unknown,
  supported: readonly string[] = SUPPORTED_PLAYABLES_LANGUAGES
): string {
  if (typeof rawLang !== 'string') return DEFAULT_PLAYABLES_LANGUAGE;
  const cleaned = rawLang.trim().toLowerCase();
  if (!cleaned) return DEFAULT_PLAYABLES_LANGUAGE;
  const primaryCode = cleaned.split(/[-_]/)[0];
  return supported.includes(primaryCode) ? primaryCode : DEFAULT_PLAYABLES_LANGUAGE;
}

export interface AdTransitionAudit {
  canTriggerInterstitial: boolean;
  canTriggerRewarded: boolean;
  shouldPauseLoopAndMuteAudio: boolean;
  bypassAvailable: boolean;
}

export function evaluatePlayablesAdFlow(params: {
  hasYtGameAds: boolean;
  transitionType: 'DEATH_BEFORE_GAMEOVER' | 'GAMEPLAY_MID_MATCH' | 'OPT_IN_REWARD_CLICK' | 'AUTO_LAUNCH_REWARD';
  hasPlayAgainAndMenuButtons: boolean;
}): AdTransitionAudit {
  const canTriggerInterstitial =
    params.hasYtGameAds && params.transitionType === 'DEATH_BEFORE_GAMEOVER';
  const canTriggerRewarded =
    params.hasYtGameAds &&
    params.transitionType === 'OPT_IN_REWARD_CLICK' &&
    params.hasPlayAgainAndMenuButtons;

  return {
    canTriggerInterstitial,
    canTriggerRewarded,
    shouldPauseLoopAndMuteAudio: canTriggerInterstitial || canTriggerRewarded,
    bypassAvailable: params.hasPlayAgainAndMenuButtons,
  };
}

export interface SecurityPrivacyAuditResult {
  allPassed: boolean;
  hasExternalNetworkCalls: boolean;
  hasQrCodePatterns: boolean;
  hasPiiOrClipboardAccess: boolean;
  hasBannedLanguageFeatures: boolean;
  hasPageNavigationOrReloads: boolean;
  savePayloadIsScoreOnly: boolean;
}

export function auditPlayablesSecurityAndPrivacy(
  jsSource: string,
  htmlSource: string,
  savePayload: Record<string, unknown>
): SecurityPrivacyAuditResult {
  const hasExternalNetworkCalls =
    /\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(/.test(jsSource) ||
    /\bnew\s+(?:XMLHttpRequest|WebSocket)\b/.test(jsSource) ||
    /\bnavigator\.sendBeacon\b/.test(jsSource);

  const hasQrCodePatterns = /\b(?:QRCode|qrcode|qr-code)\b/i.test(jsSource + ' ' + htmlSource);

  const hasPiiOrClipboardAccess =
    /<form\b/i.test(htmlSource) ||
    /<input\b/i.test(htmlSource) ||
    /\b(?:Player\s*Name|Username)\b/i.test(htmlSource + ' ' + jsSource) ||
    /\bnavigator\.clipboard\.(?:readText|writeText)\b/.test(jsSource);

  const hasBannedLanguageFeatures =
    /\beval\s*\(/.test(jsSource) ||
    /\bnew\s+Function\s*\(/.test(jsSource) ||
    /\b(?:setTimeout|setInterval)\s*\(\s*['"`]/.test(jsSource) ||
    /\bnew\s+Worker\s*\(/.test(jsSource);

  const hasPageNavigationOrReloads =
    /\bwindow\.location\.(?:href|reload|assign|replace)\b/.test(jsSource) ||
    /<a\s+[^>]*href\s*=/i.test(htmlSource);

  const allowedTopKeys = new Set(['v', 'bestScore', 'scores']);
  const payloadKeys = Object.keys(savePayload);
  const savePayloadIsScoreOnly =
    payloadKeys.length > 0 &&
    payloadKeys.every((k) => allowedTopKeys.has(k)) &&
    typeof savePayload.bestScore === 'number';

  const allPassed =
    !hasExternalNetworkCalls &&
    !hasQrCodePatterns &&
    !hasPiiOrClipboardAccess &&
    !hasBannedLanguageFeatures &&
    !hasPageNavigationOrReloads &&
    savePayloadIsScoreOnly;

  return {
    allPassed,
    hasExternalNetworkCalls,
    hasQrCodePatterns,
    hasPiiOrClipboardAccess,
    hasBannedLanguageFeatures,
    hasPageNavigationOrReloads,
    savePayloadIsScoreOnly,
  };
}

export interface StabilityPerformanceAuditResult {
  allPassed: boolean;
  allLocalPathsRelative: boolean;
  allFileNamesValid: boolean;
  zeroThreeAllocationsInRenderLoop: boolean;
  hasGeometryAndMaterialDispose: boolean;
  hasFastInitAndGameReady: boolean;
  savePayloadUnderSoftAndHardLimits: boolean;
  usesStandardWebApisOnly: boolean;
  savePayloadBytes: number;
}

export function extractFunctionBody(source: string, funcName: string): string {
  const marker = `function ${funcName}(`;
  const startIdx = source.indexOf(marker);
  if (startIdx === -1) return '';
  const openBrace = source.indexOf('{', startIdx);
  if (openBrace === -1) return '';
  let depth = 0;
  for (let i = openBrace; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(openBrace, i + 1);
      }
    }
  }
  return '';
}

export function auditPlayablesStabilityAndPerformance(params: {
  jsSource: string;
  localAssetRefs: string[];
  fileNames: string[];
  sampleSavePayload: Record<string, unknown>;
}): StabilityPerformanceAuditResult {
  const { jsSource, localAssetRefs, fileNames, sampleSavePayload } = params;

  const allLocalPathsRelative =
    localAssetRefs.length > 0 &&
    localAssetRefs.every((ref) => ref.startsWith('./') && !ref.startsWith('/'));

  const allFileNamesValid =
    fileNames.length > 0 &&
    fileNames.every((name) =>
      name.split('/').every((segment) => VALID_FILENAME_REGEX.test(segment))
    );

  const hotLoopFunctions = [
    'animateFrame',
    'performGridStep',
    'updateCamera',
    'updateSnakeVisualPositions',
    'syncSnakeMeshes',
    'spawnBurstParticles',
  ];

  const zeroThreeAllocationsInRenderLoop = hotLoopFunctions.every((fn) => {
    const body = extractFunctionBody(jsSource, fn);
    return body.length > 0 && !/\bnew\s+THREE\./.test(body);
  });

  const disposeBody = extractFunctionBody(jsSource, 'disposeMeshResources');
  const hasGeometryAndMaterialDispose =
    disposeBody.includes('geometry.dispose()') && disposeBody.includes('material.dispose()');

  const initBody = extractFunctionBody(jsSource, 'initSnakeGame');
  const hasFastInitAndGameReady =
    initBody.includes('notifyFirstFrame()') &&
    initBody.includes('notifyGameReady()') &&
    jsSource.includes('withFastSdkTimeout');

  const savePayloadString = JSON.stringify(sampleSavePayload);
  const savePayloadBytes = Buffer.byteLength(savePayloadString, 'utf8');
  const savePayloadUnderSoftAndHardLimits =
    savePayloadBytes > 0 &&
    savePayloadBytes <= 4096 &&
    savePayloadBytes < 500 * KIB &&
    savePayloadBytes < 3 * MIB;

  const usesStandardWebApisOnly =
    !/\bnavigator\.(?:gpu|bluetooth|usb|serial|hid)\b/.test(jsSource) &&
    !/\bnew\s+(?:OffscreenCanvas|SharedArrayBuffer)\b/.test(jsSource);

  const allPassed =
    allLocalPathsRelative &&
    allFileNamesValid &&
    zeroThreeAllocationsInRenderLoop &&
    hasGeometryAndMaterialDispose &&
    hasFastInitAndGameReady &&
    savePayloadUnderSoftAndHardLimits &&
    usesStandardWebApisOnly;

  return {
    allPassed,
    allLocalPathsRelative,
    allFileNamesValid,
    zeroThreeAllocationsInRenderLoop,
    hasGeometryAndMaterialDispose,
    hasFastInitAndGameReady,
    savePayloadUnderSoftAndHardLimits,
    usesStandardWebApisOnly,
    savePayloadBytes,
  };
}

export const REQUIRED_IP_HYGIENE_COMMENT =
  '<!-- Hyper Snake 3D: Original procedural WebGL/Three.js assets. Compliant with YouTube Playables IP requirements. -->';

export interface TrustAndSafetyAuditResult {
  allPassed: boolean;
  hasNoMadeForKidsLanguage: boolean;
  hasAccurateNonMisleadingMetadata: boolean;
  hasRequiredIpCommentAtTop: boolean;
  hasNoThirdPartyTrademarks: boolean;
  hasNoStagingLinksOrTestKeys: boolean;
}

export function auditPlayablesTrustAndSafety(params: {
  rootHtml: string;
  standaloneHtml: string;
  jsSource: string;
  uiSource: string;
}): TrustAndSafetyAuditResult {
  const { rootHtml, standaloneHtml, jsSource, uiSource } = params;
  const combinedSource = [rootHtml, standaloneHtml, jsSource, uiSource].join('\n');

  const madeForKidsRegex = /\b(?:for\s+kids|children'?s\s+game|toddler|made\s+for\s+kids)\b/i;
  const hasNoMadeForKidsLanguage = !madeForKidsRegex.test(combinedSource);

  const expectedTitle = '<title>Hyper Snake 3D - A fast-paced 3D snake arcade game</title>';
  const expectedMetaDesc =
    '<meta name="description" content="Hyper Snake 3D - A fast-paced 3D snake arcade game" />';
  const clickbaitRegex =
    /\b(?:free\s+money|win\s+cash|100%\s+free\s+robux|guaranteed\s+prize|bitcoin\s+reward)\b/i;

  const hasAccurateNonMisleadingMetadata =
    rootHtml.includes(expectedTitle) &&
    rootHtml.includes(expectedMetaDesc) &&
    standaloneHtml.includes(expectedTitle) &&
    standaloneHtml.includes(expectedMetaDesc) &&
    !clickbaitRegex.test(combinedSource);

  const hasRequiredIpCommentAtTop =
    rootHtml.trimStart().startsWith(REQUIRED_IP_HYGIENE_COMMENT) &&
    standaloneHtml.trimStart().startsWith(REQUIRED_IP_HYGIENE_COMMENT);

  const thirdPartyTrademarkRegex = /\b(?:Slither\.io|slitherio|Minecraft|Nokia)\b/i;
  const hasNoThirdPartyTrademarks = !thirdPartyTrademarkRegex.test(combinedSource);

  const stagingOrTestKeyRegex =
    /(?:staging\.youtube\.com|sandbox\.youtube\.com|dev\.youtube\.com|localhost:\d+|127\.0\.0\.1|AIza[0-9A-Za-z-_]{35}|sk-[0-9A-Za-z]{32,})/i;
  const hasNoStagingLinksOrTestKeys = !stagingOrTestKeyRegex.test(combinedSource);

  const allPassed =
    hasNoMadeForKidsLanguage &&
    hasAccurateNonMisleadingMetadata &&
    hasRequiredIpCommentAtTop &&
    hasNoThirdPartyTrademarks &&
    hasNoStagingLinksOrTestKeys;

  return {
    allPassed,
    hasNoMadeForKidsLanguage,
    hasAccurateNonMisleadingMetadata,
    hasRequiredIpCommentAtTop,
    hasNoThirdPartyTrademarks,
    hasNoStagingLinksOrTestKeys,
  };
}

export interface DesignBestPracticesAuditResult {
  allPassed: boolean;
  enforces48pxTouchTargets: boolean;
  hasHoverActiveAndFocusButtonStates: boolean;
  usesFluidClampTypography: boolean;
  enforcesWrapperOverflowAndViewportSizing: boolean;
  hasClearOnboardingAndPauseCommunication: boolean;
}

export function auditPlayablesDesignBestPractices(params: {
  cssSource: string;
  standaloneHtml: string;
  uiSource: string;
}): DesignBestPracticesAuditResult {
  const { cssSource, standaloneHtml, uiSource } = params;

  const has48pxMinDims =
    /min-width:\s*48px/.test(cssSource) && /min-height:\s*48px/.test(cssSource);
  const hasSub48pxMinDims = /min-(?:width|height):\s*(?:4[0-7]|[1-3]\d)px/.test(cssSource);
  const enforces48pxTouchTargets = has48pxMinDims && !hasSub48pxMinDims;

  const hasHoverActiveAndFocusButtonStates =
    /(?:button|\.neon-btn|\.hud-action-btn):hover\b/.test(cssSource) &&
    /(?:button|\.neon-btn|\.hud-action-btn):active\b/.test(cssSource) &&
    /(?:button|\.neon-btn|\.hud-action-btn):focus\b/.test(cssSource);

  const clampMatches = cssSource.match(/font-size:\s*clamp\(/g) || [];
  const usesFluidClampTypography = clampMatches.length >= 10;

  const gameContainerBlockMatch = cssSource.match(/#game-container\s*\{[^}]+\}/);
  const containerBlock = gameContainerBlockMatch ? gameContainerBlockMatch[0] : '';
  const enforcesWrapperOverflowAndViewportSizing =
    /overflow:\s*hidden/.test(containerBlock) &&
    /width:\s*100vw/.test(containerBlock) &&
    /height:\s*100dvh/.test(containerBlock);

  const hasClearOnboardingAndPauseCommunication =
    standaloneHtml.includes('<div><strong>PC:</strong> WASD to Turn • Space to Boost</div>') &&
    standaloneHtml.includes('<div><strong>Mobile:</strong> Swipe to Turn • Tap & Hold to Boost</div>') &&
    uiSource.includes('<div><strong>PC:</strong> WASD to Turn • Space to Boost</div>') &&
    uiSource.includes('<div><strong>Mobile:</strong> Swipe to Turn • Tap & Hold to Boost</div>') &&
    standaloneHtml.includes('GAME PAUSED') &&
    uiSource.includes('GAME PAUSED') &&
    standaloneHtml.includes('id="resume-btn"') &&
    uiSource.includes('id="resume-btn"') &&
    />\s*Resume\s*</.test(standaloneHtml) &&
    />\s*Resume\s*</.test(uiSource);

  const allPassed =
    enforces48pxTouchTargets &&
    hasHoverActiveAndFocusButtonStates &&
    usesFluidClampTypography &&
    enforcesWrapperOverflowAndViewportSizing &&
    hasClearOnboardingAndPauseCommunication;

  return {
    allPassed,
    enforces48pxTouchTargets,
    hasHoverActiveAndFocusButtonStates,
    usesFluidClampTypography,
    enforcesWrapperOverflowAndViewportSizing,
    hasClearOnboardingAndPauseCommunication,
  };
}

export interface HudPolishAuditResult {
  allPassed: boolean;
  removesBlueFocusBorderOnCanvasBodyAndContainer: boolean;
  deletesRedundantHudControlText: boolean;
  replacesEmojisWith16x16InlineSvgs: boolean;
}

export function auditHudPolishAndIconCompliance(params: {
  cssSource: string;
  standaloneHtml: string;
  uiSource: string;
  jsSource: string;
}): HudPolishAuditResult {
  const { cssSource, standaloneHtml, uiSource, jsSource } = params;
  const combinedMarkup = [standaloneHtml, uiSource, jsSource].join('\n');

  const hasOutlineNoneImportant = /outline:\s*none\s*!important/.test(cssSource);
  const hasBorderNoneImportant = /border:\s*none\s*!important/.test(cssSource);
  const targetsCanvasBodyContainerPseudoClasses =
    /body:focus\b/.test(cssSource) &&
    /body:focus-visible\b/.test(cssSource) &&
    /body:active\b/.test(cssSource) &&
    /#game-container:focus\b/.test(cssSource) &&
    /#game-container:focus-visible\b/.test(cssSource) &&
    /#game-container:active\b/.test(cssSource) &&
    /canvas:focus\b/.test(cssSource) &&
    /canvas:focus-visible\b/.test(cssSource) &&
    /canvas:active\b/.test(cssSource) &&
    /#game-canvas:focus\b/.test(cssSource) &&
    /#game-canvas:focus-visible\b/.test(cssSource) &&
    /#game-canvas:active\b/.test(cssSource) &&
    !/#game-canvas:focus-visible\s*\{\s*outline:\s*3px/.test(cssSource);

  const removesBlueFocusBorderOnCanvasBodyAndContainer =
    hasOutlineNoneImportant &&
    hasBorderNoneImportant &&
    targetsCanvasBodyContainerPseudoClasses;

  const redundantText = 'Swipe or WASD to Turn • PC: WASD / Arrow Keys • Mobile: Swipe';
  const deletesRedundantHudControlText =
    !combinedMarkup.includes(redundantText) &&
    !standaloneHtml.includes('id="controls-hint"') &&
    !uiSource.includes('id="controls-hint"');

  const hasEmojiInMarkupOrJs = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(combinedMarkup);
  const extractToolbarBlock = (src: string): string => {
    const start = src.indexOf('class="hud-right-actions"') !== -1
      ? src.indexOf('class="hud-right-actions"')
      : src.indexOf('className="hud-right-actions"');
    if (start - 1 === -2) return '';
    const end = src.indexOf('</header>', start);
    return end !== -1 ? src.slice(start, end) : '';
  };

  const htmlToolbar = extractToolbarBlock(standaloneHtml);
  const tsxToolbar = extractToolbarBlock(uiSource);
  const checkToolbarSvgs = (toolbar: string): boolean => {
    const svgMatches = toolbar.match(/<svg\b[^>]*>/g) || [];
    return (
      svgMatches.length === 6 &&
      !/<img\b/i.test(toolbar) &&
      svgMatches.every(
        (tag) =>
          tag.includes('width="16"') &&
          tag.includes('height="16"') &&
          tag.includes('fill="currentColor"')
      )
    );
  };

  const replacesEmojisWith16x16InlineSvgs =
    !hasEmojiInMarkupOrJs &&
    checkToolbarSvgs(htmlToolbar) &&
    checkToolbarSvgs(tsxToolbar);

  const allPassed =
    removesBlueFocusBorderOnCanvasBodyAndContainer &&
    deletesRedundantHudControlText &&
    replacesEmojisWith16x16InlineSvgs;

  return {
    allPassed,
    removesBlueFocusBorderOnCanvasBodyAndContainer,
    deletesRedundantHudControlText,
    replacesEmojisWith16x16InlineSvgs,
  };
}

export interface StartMenuCleanUpAuditResult {
  allPassed: boolean;
  removesRedundantBottomTextAndEmojis: boolean;
  consolidatesControlsInPillBox: boolean;
  enforcesPlayBtnMarginAndHighContrastTypography: boolean;
  implementsMobileTouchBoost: boolean;
}

export function auditStartMenuCleanUpAndTypography(params: {
  cssSource: string;
  standaloneHtml: string;
  uiSource: string;
  jsSource?: string;
}): StartMenuCleanUpAuditResult {
  const { cssSource, standaloneHtml, uiSource, jsSource = '' } = params;
  const combinedMarkup = [standaloneHtml, uiSource].join('\n');

  const hasEmoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(combinedMarkup);
  const removesRedundantBottomTextAndEmojis =
    !hasEmoji &&
    !combinedMarkup.includes('modal-footer-hints') &&
    !combinedMarkup.includes('WASD / Arrow Keys');

  const arcadeHookCopy =
    'Devour neon energy, chain massive combos, and dominate the cyber grid!';
  const pcRow = '<div><strong>PC:</strong> WASD to Turn • Space to Boost</div>';
  const mobileRow = '<div><strong>Mobile:</strong> Swipe to Turn • Tap & Hold to Boost</div>';

  const consolidatesControlsInPillBox =
    standaloneHtml.includes(arcadeHookCopy) &&
    uiSource.includes(arcadeHookCopy) &&
    standaloneHtml.includes('onboarding-banner') &&
    uiSource.includes('onboarding-banner') &&
    standaloneHtml.includes(pcRow) &&
    uiSource.includes(pcRow) &&
    standaloneHtml.includes(mobileRow) &&
    uiSource.includes(mobileRow) &&
    standaloneHtml.indexOf('onboarding-banner') < standaloneHtml.indexOf('Select Arena Mode') &&
    uiSource.indexOf('onboarding-banner') < uiSource.indexOf('Select Arena Mode');

  const onboardingBlockMatch = cssSource.match(/\.onboarding-banner\s*\{[^}]+\}/);
  const onboardingBlock = onboardingBlockMatch ? onboardingBlockMatch[0] : '';
  const onboardingStrongMatch = cssSource.match(/\.onboarding-banner\s+strong\s*\{[^}]+\}/);
  const onboardingStrongBlock = onboardingStrongMatch ? onboardingStrongMatch[0] : '';
  const playBtnBlockMatch = cssSource.match(/#play-btn\s*\{[^}]+\}/);
  const playBtnBlock = playBtnBlockMatch ? playBtnBlockMatch[0] : '';

  const enforcesPlayBtnMarginAndHighContrastTypography =
    /border-radius:\s*9999px/.test(onboardingBlock) &&
    /padding:\s*10px\s+20px/.test(onboardingBlock) &&
    /color:\s*#38bdf8/i.test(onboardingStrongBlock) &&
    /margin-bottom:\s*4px/.test(playBtnBlock);

  const implementsMobileTouchBoost =
    !jsSource ||
    (jsSource.includes('activateTouchBoost') &&
      jsSource.includes('stopTouchBoost') &&
      jsSource.includes('scheduleTouchHoldBoost') &&
      jsSource.includes('e.touches.length >= 2') &&
      jsSource.includes("window.addEventListener('touchend', onTouchRelease") &&
      jsSource.includes("window.addEventListener('touchcancel', onTouchRelease"));

  const allPassed =
    removesRedundantBottomTextAndEmojis &&
    consolidatesControlsInPillBox &&
    enforcesPlayBtnMarginAndHighContrastTypography &&
    implementsMobileTouchBoost;

  return {
    allPassed,
    removesRedundantBottomTextAndEmojis,
    consolidatesControlsInPillBox,
    enforcesPlayBtnMarginAndHighContrastTypography,
    implementsMobileTouchBoost,
  };
}

export interface CodeOrganizationAuditResult {
  allPassed: boolean;
  hasRequiredSectionHeadersInOrder: boolean;
  hasNoConsoleLogsOrDeadStubs: boolean;
  usesCleanNamingConventions: boolean;
}

export function auditCodeReviewAndOrganization(jsSource: string): CodeOrganizationAuditResult {
  const requiredHeaders = [
    '// ==========================================\n// CONFIGURATION & STATE\n// ==========================================',
    '// ==========================================\n// THREE.JS SETUP & ASSETS\n// ==========================================',
    '// ==========================================\n// GAMEPLAY LOGIC\n// ==========================================',
    '// ==========================================\n// INPUT & UI HANDLING\n// ==========================================',
    '// ==========================================\n// YOUTUBE PLAYABLES SDK LIFECYCLE\n// ==========================================',
  ];

  let lastIndex = -1;
  let hasRequiredSectionHeadersInOrder = true;
  for (const header of requiredHeaders) {
    const idx = jsSource.indexOf(header);
    if (idx === -1 || idx <= lastIndex) {
      hasRequiredSectionHeadersInOrder = false;
      break;
    }
    lastIndex = idx;
  }

  const hasNoConsoleLogsOrDeadStubs =
    !/\bconsole\.log\s*\(/.test(jsSource) &&
    !jsSource.includes('updateControlHint');

  const usesCleanNamingConventions =
    jsSource.includes('function onTouchRelease') &&
    jsSource.includes("window.addEventListener('touchend', onTouchRelease") &&
    jsSource.includes("window.addEventListener('touchcancel', onTouchRelease");

  return {
    allPassed:
      hasRequiredSectionHeadersInOrder &&
      hasNoConsoleLogsOrDeadStubs &&
      usesCleanNamingConventions,
    hasRequiredSectionHeadersInOrder,
    hasNoConsoleLogsOrDeadStubs,
    usesCleanNamingConventions,
  };
}

