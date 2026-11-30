import React, { useEffect } from 'react';

export const GameCanvas: React.FC = () => {
  useEffect(() => {
    const loadedGameScript = document.getElementById('snake-game-script');
    if (loadedGameScript) {
      const win = window as Window & { initSnakeGame?: () => void };
      if (typeof win.initSnakeGame === 'function') {
        win.initSnakeGame();
      }
      return;
    }

    const script = document.createElement('script');
    const existingScript = document.querySelector('script[nonce]') as HTMLScriptElement | null;
    if (existingScript?.nonce) script.nonce = existingScript.nonce;
    script.id = 'snake-game-script';
    script.src = './hyper_snake/src/game-engine.js';
    script.async = false;
    document.body.appendChild(script);
  }, []);

  return (
    <div id="game-container" className="relative overflow-hidden select-none">
      <canvas
        id="game-canvas"
        role="application"
        aria-label="Hyper Snake 3D Game Canvas"
        tabIndex={0}
        className="block w-full h-full"
      />

      <div
        id="score-popups"
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
      />

      <header className="hud-top-wrapper" role="banner" aria-label="Game Heads-Up Display">
        <div className="hud-left-stack">
          <div className="hud-score-row">
            <div className="glass-pill hud-score-pill" role="region" aria-label="Scoreboard">
              <div className="hud-stat-block">
                <div className="hud-stat-label text-cyan-400">Score</div>
                <div
                  id="score-display"
                  aria-live="polite"
                  className="hud-score-value font-display text-white tabular-nums"
                >
                  0
                </div>
              </div>
              <div className="hud-divider" aria-hidden="true" />
              <div className="hud-stat-block">
                <div className="hud-stat-label text-amber-400">Best</div>
                <div
                  id="best-score-display"
                  className="hud-best-value font-display text-amber-200 tabular-nums"
                >
                  0
                </div>
              </div>
              <div id="combo-badge" className="hidden hud-combo-badge" aria-live="polite">
                <span className="hud-combo-text tabular-nums" id="combo-text">
                  x2
                </span>
              </div>
            </div>

            <div id="powerup-timers" className="hud-powerups" aria-live="polite" />
          </div>

          <div id="stats-bar" className="hud-sub-stack">
            <div
              className="glass-pill hud-sub-pill"
              role="region"
              aria-label="Snake Progression and Boost"
            >
              <div className="hud-sub-item">
                <span className="hud-sub-label">Length</span>
                <span
                  id="length-display"
                  className="hud-sub-value font-display text-emerald-400 tabular-nums"
                >
                  3
                </span>
              </div>
              <div className="hud-sub-divider" aria-hidden="true" />
              <div className="hud-sub-item">
                <span className="hud-sub-label">LVL</span>
                <span
                  id="level-display"
                  className="hud-sub-value font-display text-cyan-300 tabular-nums"
                >
                  1
                </span>
              </div>
              <div className="hud-sub-divider" aria-hidden="true" />
              <div className="hud-sub-item">
                <span className="hud-sub-label">BOOST</span>
                <div
                  className="hud-boost-track"
                  role="progressbar"
                  aria-label="Boost Energy"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={100}
                >
                  <div
                    id="boost-bar"
                    className="hud-boost-fill"
                    style={{ width: '100%' }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="hud-right-actions" role="toolbar" aria-label="Game Settings and Controls">
          <button
            id="camera-btn"
            type="button"
            aria-label="Switch Camera View"
            title="Switch Camera View (C)"
            className="glass-pill neon-btn hud-action-btn"
          >
            <svg
              aria-hidden="true"
              className="hud-action-icon text-cyan-400"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" />
            </svg>
            <span id="camera-label" className="hud-btn-label">
              Iso 3D
            </span>
          </button>

          <button
            id="music-btn"
            type="button"
            aria-label="Toggle Background Music"
            aria-pressed={true}
            title="Toggle Background Music (B)"
            className="glass-pill neon-btn hud-action-btn"
          >
            <svg
              id="music-icon"
              aria-hidden="true"
              className="hud-action-icon text-fuchsia-400"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
            </svg>
            <svg
              id="music-off-icon"
              aria-hidden="true"
              className="hud-action-icon text-rose-400 hidden"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M4.27 3L3 4.27l9 9v.28c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4v-1.73L19.73 21 21 19.73 4.27 3zM14 7h4V3h-6v5.18l2 2V7z" />
            </svg>
            <span id="music-label" className="hud-btn-label">
              BGM: On
            </span>
          </button>

          <button
            id="sound-btn"
            type="button"
            aria-label="Toggle Sound Effects"
            aria-pressed={true}
            title="Toggle Sound Effects (M)"
            className="glass-pill neon-btn hud-action-btn"
          >
            <svg
              id="sound-on-icon"
              aria-hidden="true"
              className="hud-action-icon text-emerald-400"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
            </svg>
            <svg
              id="sound-off-icon"
              aria-hidden="true"
              className="hud-action-icon text-rose-400 hidden"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
            </svg>
            <span id="sound-label" className="hud-btn-label hud-sfx-label text-emerald-300">
              SFX: On
            </span>
          </button>

          <button
            id="pause-btn"
            type="button"
            aria-label="Pause Game"
            title="Pause Game (P / Esc)"
            className="glass-pill neon-btn hud-action-btn hud-icon-only-btn"
          >
            <svg
              aria-hidden="true"
              className="hud-action-icon text-amber-300"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
            </svg>
          </button>
        </div>
      </header>

      <div
        id="main-menu-modal"
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="main-menu-title"
      >
        <div className="glass-panel modal-card">
          <div className="modal-header-group">
            <h1 id="main-menu-title" className="modal-title font-display">
              HYPER SNAKE 3D
            </h1>
            <p className="modal-subtitle">
              Devour neon energy, chain massive combos, and dominate the cyber grid!
            </p>
            <div className="onboarding-banner" role="note" aria-label="Game Controls Onboarding">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                <div><strong>PC:</strong> WASD to Turn • Space to Boost</div>
                <div><strong>Mobile:</strong> Swipe to Turn • Tap & Hold to Boost</div>
              </div>
            </div>
          </div>

          <div className="modal-section">
            <div id="mode-selector-label" className="modal-section-label">
              Select Arena Mode
            </div>
            <div
              className="mode-grid"
              id="mode-selector"
              role="group"
              aria-labelledby="mode-selector-label"
            >
              <button
                type="button"
                data-mode="classic"
                aria-label="Classic Arena Mode: Standard walls and rising speed"
                aria-pressed={true}
                className="mode-btn neon-btn rounded-2xl p-2.5 border text-left transition-all bg-cyan-500/20 border-cyan-400 text-white"
              >
                <div className="mode-icon-wrap" aria-hidden="true">
                  <svg
                    aria-hidden="true"
                    className="mode-icon text-cyan-400"
                    style={{ filter: 'drop-shadow(0 0 6px rgba(34, 211, 238, 0.75))' }}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <path strokeLinecap="round" d="M3 9h18M3 15h18M9 3v18M15 3v18" />
                  </svg>
                </div>
                <div className="mode-card-title">Classic</div>
                <div className="mode-card-desc">Standard walls &amp; rising speed</div>
              </button>
              <button
                type="button"
                data-mode="portal"
                aria-label="Portal Zen Arena Mode: Wrap-around neon borders"
                aria-pressed={false}
                className="mode-btn neon-btn rounded-2xl p-2.5 border text-left transition-all bg-slate-800/60 border-slate-700/80 text-slate-300 hover:border-slate-500"
              >
                <div className="mode-icon-wrap" aria-hidden="true">
                  <svg
                    aria-hidden="true"
                    className="mode-icon text-purple-400"
                    style={{ filter: 'drop-shadow(0 0 6px rgba(192, 132, 252, 0.8))' }}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="12" cy="12" r="9" strokeDasharray="4 2" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7a5 5 0 1 1-4.33 2.5" />
                    <circle cx="12" cy="12" r="2" fill="currentColor" />
                  </svg>
                </div>
                <div className="mode-card-title">Portal Zen</div>
                <div className="mode-card-desc">Wrap-around neon borders</div>
              </button>
              <button
                type="button"
                data-mode="rush"
                aria-label="Hazard Rush Arena Mode: 3D crystal pillars and 1.5x points"
                aria-pressed={false}
                className="mode-btn neon-btn rounded-2xl p-2.5 border text-left transition-all bg-slate-800/60 border-slate-700/80 text-slate-300 hover:border-slate-500"
              >
                <div className="mode-icon-wrap" aria-hidden="true">
                  <svg
                    aria-hidden="true"
                    className="mode-icon text-amber-400"
                    style={{ filter: 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.8))' }}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"
                    />
                  </svg>
                </div>
                <div className="mode-card-title">Hazard Rush</div>
                <div className="mode-card-desc">3D crystal pillars &amp; 1.5x pts</div>
              </button>
            </div>
          </div>

          <div className="modal-btn-stack">
            <button
              id="play-btn"
              type="button"
              aria-label="Start Game"
              className="neon-btn modal-primary-btn font-display"
            >
              PLAY
            </button>
          </div>
        </div>
      </div>

      <div
        id="pause-modal"
        className="hidden modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-modal-title"
      >
        <div className="glass-panel modal-card">
          <div className="modal-header-group">
            <h2 id="pause-modal-title" className="modal-pause-title font-display">
              GAME PAUSED
            </h2>
            <p className="modal-subtitle">
              Match paused — your current score and arena progress are saved.
            </p>
          </div>

          <div className="modal-btn-stack">
            <button
              id="resume-btn"
              type="button"
              aria-label="Resume Game"
              className="neon-btn modal-primary-btn font-display"
            >
              Resume
            </button>
            <button
              id="restart-btn"
              type="button"
              aria-label="Restart Match"
              className="neon-btn modal-secondary-btn"
            >
              Restart Match
            </button>
            <button
              id="pause-menu-btn"
              type="button"
              aria-label="Return to Main Menu"
              className="neon-btn modal-tertiary-btn"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>

      <div
        id="game-over-modal"
        className="hidden modal-backdrop modal-backdrop-dark"
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-over-title"
      >
        <div className="glass-panel modal-card">
          <div className="modal-header-group">
            <h2 id="game-over-title" className="modal-gameover-title font-display">
              GAME OVER
            </h2>
            <p id="game-over-reason" className="modal-subtitle" aria-live="assertive">
              Your viper collided with the arena barrier.
            </p>
          </div>

          <div className="gameover-stats-grid" role="region" aria-label="Match Statistics">
            <div className="gameover-stat-card">
              <div className="gameover-stat-label text-cyan-400">Final Score</div>
              <div
                id="final-score"
                className="gameover-stat-value font-display text-white tabular-nums"
              >
                0
              </div>
            </div>
            <div className="gameover-stat-card">
              <div className="gameover-stat-label text-amber-400">Best Score</div>
              <div
                id="final-best"
                className="gameover-stat-value font-display text-amber-300 tabular-nums"
              >
                0
              </div>
            </div>
            <div className="gameover-stat-card">
              <div className="gameover-stat-label text-emerald-400">Max Length</div>
              <div
                id="final-length"
                className="gameover-stat-value font-display text-emerald-300 tabular-nums"
              >
                3
              </div>
            </div>
          </div>

          <div className="modal-btn-stack">
            <button
              id="play-again-btn"
              type="button"
              aria-label="Play Again"
              className="neon-btn modal-primary-btn font-display"
            >
              Play Again
            </button>
            <button
              id="rewarded-ad-btn"
              type="button"
              aria-label="Watch Ad to Revive"
              className="neon-btn modal-secondary-btn hidden"
            >
              Watch Ad to Continue
            </button>
            <button
              id="game-over-menu-btn"
              type="button"
              aria-label="Return to Main Menu"
              className="neon-btn modal-secondary-btn"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
