import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateLevelFromLength,
  calculateBaseStepInterval,
  calculateEffectiveStepMetrics,
  calculateFoodScore,
  calculateBoostEconomy,
  validatePlayablesBundle,
  resolveForgivingSwipe,
  bufferTurnInput,
  resolveCoyoteEscape,
  resolvePlayablesLanguage,
  evaluatePlayablesAdFlow,
  auditPlayablesSecurityAndPrivacy,
  auditPlayablesStabilityAndPerformance,
  auditPlayablesTrustAndSafety,
  auditPlayablesDesignBestPractices,
  auditHudPolishAndIconCompliance,
  auditStartMenuCleanUpAndTypography,
  auditCodeReviewAndOrganization,
} from './gameLogic';

test('calculateLevelFromLength matches game-engine.js Math.floor(len / 4) + 1', () => {
  assert.equal(calculateLevelFromLength(3), 1);
  assert.equal(calculateLevelFromLength(4), 2);
  assert.equal(calculateLevelFromLength(7), 2);
  assert.equal(calculateLevelFromLength(8), 3);
  assert.equal(calculateLevelFromLength(52), 14);
});

test('calculateBaseStepInterval scales from 145ms down to 78ms cap at Level 14', () => {
  assert.equal(calculateBaseStepInterval(1), 0.145);
  assert.equal(calculateBaseStepInterval(2), 0.1395);
  assert.equal(calculateBaseStepInterval(13), 0.079);
  assert.equal(calculateBaseStepInterval(14), 0.078);
  assert.equal(calculateBaseStepInterval(25), 0.078);
});

test('calculateFoodScore stacks combo, rush 1.5x, and 2x gold multiplier accurately', () => {
  assert.equal(calculateFoodScore('apple', 1, 'classic', false), 10);
  assert.equal(calculateFoodScore('gold', 8, 'rush', true), 1200);
  assert.equal(calculateFoodScore('magnet', 3, 'rush', false), 113);
});

test('calculateEffectiveStepMetrics computes boost speed and Rush obstacle cap', () => {
  const startMetrics = calculateEffectiveStepMetrics(3, false, 'rush');
  assert.equal(startMetrics.level, 1);
  assert.equal(startMetrics.rushObstaclesCount, 6);
  assert.equal(startMetrics.msPerTile, 145);

  const maxBoostMetrics = calculateEffectiveStepMetrics(52, true, 'rush');
  assert.equal(maxBoostMetrics.level, 14);
  assert.equal(maxBoostMetrics.rushObstaclesCount, 16);
  assert.equal(maxBoostMetrics.msPerTile, 42.2);
});

test('calculateBoostEconomy models drain, recharge, and orb refill', () => {
  const drained = calculateBoostEconomy(100, true, 1.0, 0);
  assert.equal(drained.nextEnergy, 62);
  assert.equal(drained.maxContinuousBoostSec, 2.63);

  const refilled = calculateBoostEconomy(50, false, 1.0, 1);
  assert.equal(refilled.nextEnergy, 86);
});

test('validatePlayablesBundle verifies bundle file manifest and relative paths', () => {
  const bundleFiles = [
    { path: 'index.html', bytes: 8500 },
    { path: 'src/ui-styles.css', bytes: 14800 },
    { path: 'src/game-engine.js', bytes: 71000 },
    { path: 'src/three-core.min.js', bytes: 199309 },
    { path: 'src/three-webgl.min.js', bytes: 365557 },
  ];
  const relativeRefs = [
    './src/ui-styles.css',
    './src/three-core.min.js',
    './src/three-webgl.min.js',
    './src/game-engine.js',
  ];
  const savePayload = {
    v: 1,
    scores: { classic: 1420, portal: 980, rush: 2350 },
  };

  const res = validatePlayablesBundle(bundleFiles, relativeRefs, savePayload);
  assert.equal(res.allPassed, true);
  assert.equal(res.filesOver512KiB.length, 0);
  assert.equal(res.invalidFileNames.length, 0);
  assert.equal(res.fileCount, 5);
  assert.ok(res.maxFileKiB < 512);
});

test('resolveForgivingSwipe biases diagonal up-and-left swipe into clean LEFT turn when moving UP', () => {
  const movingUp = { x: 0, z: -1 };
  // Player swipes diagonally up-and-left: |dy| is larger than |dx| (-11px left, -24px up)
  const dir = resolveForgivingSwipe(-11, -24, movingUp, 'iso', 0, null);
  assert.equal(dir, 'LEFT');

  // Player swipes diagonally right-and-up while moving RIGHT (+22px right, -10px up)
  const movingRight = { x: 1, z: 0 };
  const dirUp = resolveForgivingSwipe(22, -10, movingRight, 'iso', 0, null);
  assert.equal(dirUp, 'UP');

  // Straight follow-through of the same diagonal swipe does not trigger a false second turn
  const initialAngle = Math.atan2(-24, -11);
  const followThrough = resolveForgivingSwipe(-15, -30, { x: -1, z: 0 }, 'iso', 1, initialAngle);
  assert.equal(followThrough, null);
});

test('bufferTurnInput stores early swipes and allows correcting a single buffered turn', () => {
  const currentUp = { x: 0, z: -1 };
  // Early swipe LEFT
  const step1 = bufferTurnInput([], currentUp, { x: -1, z: 0 }, 3);
  assert.equal(step1.accepted, true);
  assert.deepEqual(step1.nextDirection, { x: -1, z: 0 });
  assert.equal(step1.queue.length, 1);

  // Chained swipe DOWN (U-turn around corner)
  const step2 = bufferTurnInput(step1.queue, currentUp, { x: 0, z: 1 }, 3);
  assert.equal(step2.accepted, true);
  assert.equal(step2.queue.length, 2);
  assert.deepEqual(step2.queue[1], { x: 0, z: 1 });

  // Correcting an early LEFT turn to RIGHT before hitting the intersection
  const corrected = bufferTurnInput(step1.queue, currentUp, { x: 1, z: 0 }, 3);
  assert.equal(corrected.accepted, true);
  assert.equal(corrected.queue.length, 1);
  assert.deepEqual(corrected.nextDirection, { x: 1, z: 0 });
});

test('resolveCoyoteEscape cancels collision when valid escape turn arrives within grace window', () => {
  const movingUp = { x: 0, z: -1 };
  const rescue = resolveCoyoteEscape(0.11, movingUp, { x: -1, z: 0 }, true);
  assert.equal(rescue.rescued, true);
  assert.deepEqual(rescue.newDir, { x: -1, z: 0 });
  assert.equal(rescue.remainingTimerSec, 0);

  // Expired timer cannot rescue
  const expired = resolveCoyoteEscape(0, movingUp, { x: -1, z: 0 }, true);
  assert.equal(expired.rescued, false);
});

test('resolvePlayablesLanguage normalizes English variants and defaults unsupported or missing codes to en', () => {
  assert.equal(resolvePlayablesLanguage('en'), 'en');
  assert.equal(resolvePlayablesLanguage('en-US'), 'en');
  assert.equal(resolvePlayablesLanguage('EN_gb'), 'en');
  assert.equal(resolvePlayablesLanguage('fr-FR'), 'en');
  assert.equal(resolvePlayablesLanguage('ja'), 'en');
  assert.equal(resolvePlayablesLanguage(''), 'en');
  assert.equal(resolvePlayablesLanguage(null), 'en');
  assert.equal(resolvePlayablesLanguage(undefined), 'en');
});

test('evaluatePlayablesAdFlow enforces interstitial on death transition, opt-in rewarded ads, and lifecycle pause/mute', () => {
  const deathTransition = evaluatePlayablesAdFlow({
    hasYtGameAds: true,
    transitionType: 'DEATH_BEFORE_GAMEOVER',
    hasPlayAgainAndMenuButtons: true,
  });
  assert.equal(deathTransition.canTriggerInterstitial, true);
  assert.equal(deathTransition.canTriggerRewarded, false);
  assert.equal(deathTransition.shouldPauseLoopAndMuteAudio, true);
  assert.equal(deathTransition.bypassAvailable, true);

  const midGameplay = evaluatePlayablesAdFlow({
    hasYtGameAds: true,
    transitionType: 'GAMEPLAY_MID_MATCH',
    hasPlayAgainAndMenuButtons: true,
  });
  assert.equal(midGameplay.canTriggerInterstitial, false);
  assert.equal(midGameplay.shouldPauseLoopAndMuteAudio, false);

  const autoLaunchReward = evaluatePlayablesAdFlow({
    hasYtGameAds: true,
    transitionType: 'AUTO_LAUNCH_REWARD',
    hasPlayAgainAndMenuButtons: true,
  });
  assert.equal(autoLaunchReward.canTriggerRewarded, false);

  const optInReward = evaluatePlayablesAdFlow({
    hasYtGameAds: true,
    transitionType: 'OPT_IN_REWARD_CLICK',
    hasPlayAgainAndMenuButtons: true,
  });
  assert.equal(optInReward.canTriggerRewarded, true);
  assert.equal(optInReward.shouldPauseLoopAndMuteAudio, true);
  assert.equal(optInReward.bypassAvailable, true);
});

test('auditPlayablesSecurityAndPrivacy verifies actual project files pass Sections 3, 4, 5, 7, and 8 compliance', () => {
  const rootDir = process.cwd();
  const gameEngineJs = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/game-engine.js'),
    'utf8'
  );
  const standaloneHtml = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/index.html'),
    'utf8'
  );
  const rootHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const gameCanvasTsx = fs.readFileSync(
    path.join(rootDir, 'src/components/GameCanvas.tsx'),
    'utf8'
  );

  const auditResult = auditPlayablesSecurityAndPrivacy(
    gameEngineJs + '\n' + gameCanvasTsx,
    standaloneHtml + '\n' + rootHtml,
    {
      bestScore: 1850,
      v: 1,
      scores: { classic: 1850, portal: 940, rush: 1520 },
    }
  );

  assert.equal(auditResult.allPassed, true);
  assert.equal(auditResult.hasExternalNetworkCalls, false);
  assert.equal(auditResult.hasQrCodePatterns, false);
  assert.equal(auditResult.hasPiiOrClipboardAccess, false);
  assert.equal(auditResult.hasBannedLanguageFeatures, false);
  assert.equal(auditResult.hasPageNavigationOrReloads, false);
  assert.equal(auditResult.savePayloadIsScoreOnly, true);
});

test('auditPlayablesStabilityAndPerformance verifies Sections 1-10 relative paths, zero render-loop allocations, disposal, fast init, and save limits', () => {
  const rootDir = process.cwd();
  const gameEngineJs = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/game-engine.js'),
    'utf8'
  );
  const standaloneHtml = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/index.html'),
    'utf8'
  );
  const rootHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

  const extractLocalRefs = (html: string): string[] => {
    const refs: string[] = [];
    const regex = /(?:src|href)=["']([^"']+)["']/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      const url = match[1];
      if (!url.startsWith('https://www.youtube.com/game_api/ytgame.js')) {
        refs.push(url);
      }
    }
    return refs;
  };

  const localRefs = [
    ...extractLocalRefs(standaloneHtml),
    ...extractLocalRefs(rootHtml),
    './hyper_snake/src/game-engine.js',
  ];

  const srcFiles = fs.readdirSync(path.join(rootDir, 'public/hyper_snake/src')).map(
    (f) => `src/${f}`
  );
  const fileNames = ['index.html', ...srcFiles];

  const stabilityAudit = auditPlayablesStabilityAndPerformance({
    jsSource: gameEngineJs,
    localAssetRefs: localRefs,
    fileNames,
    sampleSavePayload: {
      bestScore: 150,
      v: 1,
      scores: { classic: 150, portal: 0, rush: 0 },
    },
  });

  assert.equal(stabilityAudit.allPassed, true);
  assert.equal(stabilityAudit.allLocalPathsRelative, true);
  assert.equal(stabilityAudit.allFileNamesValid, true);
  assert.equal(stabilityAudit.zeroThreeAllocationsInRenderLoop, true);
  assert.equal(stabilityAudit.hasGeometryAndMaterialDispose, true);
  assert.equal(stabilityAudit.hasFastInitAndGameReady, true);
  assert.equal(stabilityAudit.savePayloadUnderSoftAndHardLimits, true);
  assert.equal(stabilityAudit.usesStandardWebApisOnly, true);
  assert.ok(stabilityAudit.savePayloadBytes < 128);
});

test('auditPlayablesTrustAndSafety verifies Sections 1-3 general audience alignment, accurate metadata, IP hygiene comment, and zero staging links', () => {
  const rootDir = process.cwd();
  const rootHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const standaloneHtml = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/index.html'),
    'utf8'
  );
  const gameEngineJs = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/game-engine.js'),
    'utf8'
  );
  const gameCanvasTsx = fs.readFileSync(
    path.join(rootDir, 'src/components/GameCanvas.tsx'),
    'utf8'
  );

  const trustAudit = auditPlayablesTrustAndSafety({
    rootHtml,
    standaloneHtml,
    jsSource: gameEngineJs,
    uiSource: gameCanvasTsx,
  });

  assert.equal(trustAudit.allPassed, true);
  assert.equal(trustAudit.hasNoMadeForKidsLanguage, true);
  assert.equal(trustAudit.hasAccurateNonMisleadingMetadata, true);
  assert.equal(trustAudit.hasRequiredIpCommentAtTop, true);
  assert.equal(trustAudit.hasNoThirdPartyTrademarks, true);
  assert.equal(trustAudit.hasNoStagingLinksOrTestKeys, true);
});

test('auditPlayablesDesignBestPractices verifies 48x48px touch targets, button states, clamp typography, 100vw/100dvh overflow hidden, and clear onboarding/pause communication', () => {
  const rootDir = process.cwd();
  const cssSource = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/ui-styles.css'),
    'utf8'
  );
  const standaloneHtml = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/index.html'),
    'utf8'
  );
  const gameCanvasTsx = fs.readFileSync(
    path.join(rootDir, 'src/components/GameCanvas.tsx'),
    'utf8'
  );

  const designAudit = auditPlayablesDesignBestPractices({
    cssSource,
    standaloneHtml,
    uiSource: gameCanvasTsx,
  });

  assert.equal(designAudit.allPassed, true);
  assert.equal(designAudit.enforces48pxTouchTargets, true);
  assert.equal(designAudit.hasHoverActiveAndFocusButtonStates, true);
  assert.equal(designAudit.usesFluidClampTypography, true);
  assert.equal(designAudit.enforcesWrapperOverflowAndViewportSizing, true);
  assert.equal(designAudit.hasClearOnboardingAndPauseCommunication, true);
});

test('auditHudPolishAndIconCompliance verifies blue focus border removal, redundant HUD text deletion, and 16x16 fill=currentColor inline SVGs', () => {
  const rootDir = process.cwd();
  const cssSource = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/ui-styles.css'),
    'utf8'
  );
  const standaloneHtml = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/index.html'),
    'utf8'
  );
  const gameCanvasTsx = fs.readFileSync(
    path.join(rootDir, 'src/components/GameCanvas.tsx'),
    'utf8'
  );
  const gameEngineJs = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/game-engine.js'),
    'utf8'
  );

  const hudAudit = auditHudPolishAndIconCompliance({
    cssSource,
    standaloneHtml,
    uiSource: gameCanvasTsx,
    jsSource: gameEngineJs,
  });

  assert.equal(hudAudit.allPassed, true);
  assert.equal(hudAudit.removesBlueFocusBorderOnCanvasBodyAndContainer, true);
  assert.equal(hudAudit.deletesRedundantHudControlText, true);
  assert.equal(hudAudit.replacesEmojisWith16x16InlineSvgs, true);
});

test('auditStartMenuCleanUpAndTypography verifies removal of bottom footer hints/emojis, consolidated pill controls, PLAY button spacing, and mobile touch boost', () => {
  const rootDir = process.cwd();
  const cssSource = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/ui-styles.css'),
    'utf8'
  );
  const standaloneHtml = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/index.html'),
    'utf8'
  );
  const gameCanvasTsx = fs.readFileSync(
    path.join(rootDir, 'src/components/GameCanvas.tsx'),
    'utf8'
  );
  const gameEngineJs = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/game-engine.js'),
    'utf8'
  );

  const startMenuAudit = auditStartMenuCleanUpAndTypography({
    cssSource,
    standaloneHtml,
    uiSource: gameCanvasTsx,
    jsSource: gameEngineJs,
  });

  assert.equal(startMenuAudit.allPassed, true);
  assert.equal(startMenuAudit.removesRedundantBottomTextAndEmojis, true);
  assert.equal(startMenuAudit.consolidatesControlsInPillBox, true);
  assert.equal(startMenuAudit.enforcesPlayBtnMarginAndHighContrastTypography, true);
  assert.equal(startMenuAudit.implementsMobileTouchBoost, true);
});

test('auditCodeReviewAndOrganization verifies 5 professional section headers, zero console.log or dead stubs, and clean naming conventions', () => {
  const rootDir = process.cwd();
  const gameEngineJs = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/game-engine.js'),
    'utf8'
  );

  const codeAudit = auditCodeReviewAndOrganization(gameEngineJs);
  assert.equal(codeAudit.allPassed, true);
  assert.equal(codeAudit.hasRequiredSectionHeadersInOrder, true);
  assert.equal(codeAudit.hasNoConsoleLogsOrDeadStubs, true);
  assert.equal(codeAudit.usesCleanNamingConventions, true);
});

test('repository structure is sanitized with zero .aistudio, artifacts, brain, .tempmediaStorage, or media_* leftovers and all HTML asset paths resolve cleanly', () => {
  const rootDir = process.cwd();
  assert.equal(fs.existsSync(path.join(rootDir, '.aistudio')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'artifacts')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'brain')), false);
  assert.equal(fs.existsSync(path.join(rootDir, '.tempmediaStorage')), false);

  const rootHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const standaloneHtml = fs.readFileSync(path.join(rootDir, 'public/hyper_snake/index.html'), 'utf8');

  assert.equal(/media_\d+|tempmediaStorage|\.aistudio/.test(rootHtml), false);
  assert.equal(/media_\d+|tempmediaStorage|\.aistudio/.test(standaloneHtml), false);

  // Verify all local relative script/style paths in standalone bundle resolve on disk
  const standaloneRefs = ['./src/ui-styles.css', './src/three-core.min.js', './src/three-webgl.min.js', './src/game-engine.js'];
  for (const relPath of standaloneRefs) {
    assert.equal(
      fs.existsSync(path.join(rootDir, 'public/hyper_snake', relPath)),
      true,
      `Expected ${relPath} to exist in public/hyper_snake`
    );
  }
});

test('Playables SDK certification checks: official ad methods, loadData race guard, strict top-level namespaces, and CSP nonce propagation', () => {
  const rootDir = process.cwd();
  const gameEngineJs = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/src/game-engine.js'),
    'utf8'
  );
  const standaloneHtml = fs.readFileSync(
    path.join(rootDir, 'public/hyper_snake/index.html'),
    'utf8'
  );
  const gameCanvasTsx = fs.readFileSync(
    path.join(rootDir, 'src/components/GameCanvas.tsx'),
    'utf8'
  );

  // 1. Official YouTube Ad SDK methods & opt-in #rewarded-ad-btn DOM element
  assert.equal(/showInterstitialAd|showRewardedAd/.test(gameEngineJs), false);
  assert.equal(gameEngineJs.includes('ytgame.ads.requestInterstitialAd()'), true);
  assert.equal(gameEngineJs.includes("ytgame.ads.requestRewardedAd('revive_snake') === true"), true);
  assert.equal(
    standaloneHtml.includes(
      '<button id="rewarded-ad-btn" type="button" aria-label="Watch Ad to Revive" class="neon-btn modal-secondary-btn hidden">Watch Ad to Continue</button>'
    ),
    true
  );

  // 2. Cloud save loadData() race condition guard
  assert.equal(gameEngineJs.includes('await ytgame.game.loadData()'), true);
  assert.equal(gameEngineJs.includes('isCloudDataLoaded = true'), true);
  assert.equal(gameEngineJs.includes('if (!isCloudDataLoaded) return;'), true);
  assert.equal(/withFastSdkTimeout\s*\(\s*loadData/.test(gameEngineJs), false);

  // 3. Official SDK top-level namespaces only
  const requiredNamespaces = [
    'ytgame.game.firstFrameReady()',
    'ytgame.game.gameReady()',
    'ytgame.game.loadData()',
    'ytgame.game.saveData(',
    'ytgame.engagement.sendScore({ value:',
    'ytgame.system.isAudioEnabled()',
    'ytgame.system.onAudioEnabledChange(',
    'ytgame.system.onPause(',
    'ytgame.system.onResume(',
    'ytgame.system.getLanguage()',
    'ytgame.ads.requestInterstitialAd()',
    "ytgame.ads.requestRewardedAd('revive_snake')",
  ];
  for (const nsCall of requiredNamespaces) {
    assert.equal(gameEngineJs.includes(nsCall), true, `Expected ${nsCall} in game-engine.js`);
  }

  assert.equal(
    /\bytgame\.(?:firstFrameReady|gameReady|loadData|saveData|sendScore|isAudioEnabled|onAudioEnabledChange|onPause|onResume|getLanguage)\b/.test(
      gameEngineJs
    ),
    false
  );

  // 4. CSP nonce fix in GameCanvas.tsx
  assert.equal(gameCanvasTsx.includes("document.querySelector('script[nonce]')"), true);
  assert.equal(gameCanvasTsx.includes('if (existingScript?.nonce) script.nonce = existingScript.nonce;'), true);
});



