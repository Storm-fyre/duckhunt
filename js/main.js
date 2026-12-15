import { GyroAimController } from "./gyro.js";
import { InputManager } from "./input.js";
import { SpatialAudioEngine } from "./audio.js";
import { DuckShooterGame, ZOOM_LEVELS } from "./game.js";

const canvas = document.getElementById("game-canvas");
const startOverlay = document.getElementById("start-overlay");
const startStatus = document.getElementById("start-status");
const hud = document.getElementById("hud");

const reticleEl = document.getElementById("reticle");
const hitmarkerEl = document.getElementById("hitmarker");
const scopeVignetteEl = document.getElementById("scope-vignette");
const edgeIndicatorsEl = document.getElementById("edge-indicators");
const hitPopupsEl = document.getElementById("hit-popups");
const waveBannerEl = document.getElementById("wave-banner");

const scoreValEl = document.getElementById("score-val");
const hitsValEl = document.getElementById("hits-val");
const accValEl = document.getElementById("acc-val");
const waveValEl = document.getElementById("wave-val");
const streakValEl = document.getElementById("streak-val");
const zoomValEl = document.getElementById("zoom-val");

const compassShellEl = document.querySelector(".compass-shell");
const compassTrackEl = document.getElementById("compass-track");
const headingDegEl = document.getElementById("heading-deg");

const diagPanelEl = document.getElementById("diag-panel");
const diagSecureEl = document.getElementById("diag-secure");
const diagGyroEl = document.getElementById("diag-gyro");
const diagAnglesEl = document.getElementById("diag-angles");
const diagFpsEl = document.getElementById("diag-fps");
const diagMouseEl = document.getElementById("diag-mouse");

const btnStart = document.getElementById("btn-start");
const btnRecenter = document.getElementById("btn-recenter");
const btnAimMode = document.getElementById("btn-aim-mode");
const btnZoom = document.getElementById("btn-zoom");
const btnAudio = document.getElementById("btn-audio");
const btnTheme = document.getElementById("btn-theme");
const btnFullscreen = document.getElementById("btn-fullscreen");
const btnDiag = document.getElementById("btn-diag");
const btnPause = document.getElementById("btn-pause");
const pauseOverlayEl = document.getElementById("pause-overlay");
const pauseSummaryEl = document.getElementById("pause-summary");
const btnResume = document.getElementById("btn-resume");
const btnRestart = document.getElementById("btn-restart");
const btnBack = document.getElementById("btn-back");
const themeMetaEl = document.querySelector('meta[name="theme-color"]');
const themePills = Array.from(document.querySelectorAll("[data-theme]"));
const difficultyPills = Array.from(document.querySelectorAll("[data-difficulty]"));

// Build 3-cycle 360-degree compass track (15 deg per mark, 36px wide)
const MARK_WIDTH = 36;
const DEG_PER_MARK = 15;
const PX_PER_DEG = MARK_WIDTH / DEG_PER_MARK;
const MARKS_PER_CYCLE = 360 / DEG_PER_MARK; // 24

const CARDINAL_MAP = {
  0: "N",
  45: "NE",
  90: "E",
  135: "SE",
  180: "S",
  225: "SW",
  270: "W",
  315: "NW",
};

function buildCompassTrack() {
  const frag = document.createDocumentFragment();
  for (let cycle = 0; cycle < 3; cycle++) {
    for (let deg = 0; deg < 360; deg += DEG_PER_MARK) {
      const el = document.createElement("div");
      const label = CARDINAL_MAP[deg] ?? String(deg);
      const isCardinal = deg % 90 === 0;
      el.className = isCardinal ? "compass-mark cardinal" : "compass-mark";
      el.textContent = label;
      frag.appendChild(el);
    }
  }
  compassTrackEl.appendChild(frag);
}
buildCompassTrack();

// Pool edge arrow nodes to avoid DOM allocations per frame
const arrowPool = [];
function getArrowNode(index) {
  while (arrowPool.length <= index) {
    const el = document.createElement("div");
    el.className = "edge-arrow";
    el.style.display = "none";
    edgeIndicatorsEl.appendChild(el);
    arrowPool.push(el);
  }
  return arrowPool[index];
}

let hitmarkerTimer = null;
let recoilTimer = null;
let waveBannerTimer = null;

const uiBridge = {
  updateStats({ score, hits, acc, wave, streak }) {
    scoreValEl.textContent = String(score);
    hitsValEl.textContent = String(hits);
    accValEl.textContent = `${acc}%`;
    waveValEl.textContent = String(wave);
    streakValEl.textContent = `x${streak}`;
  },

  updateCompass(headingDeg) {
    const shellWidth = compassShellEl.clientWidth || 280;
    const centerCycleZero = (MARKS_PER_CYCLE + 0.5) * MARK_WIDTH;
    const offset = shellWidth * 0.5 - (centerCycleZero + headingDeg * PX_PER_DEG);
    compassTrackEl.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;

    const rounded = Math.round(headingDeg) % 360;
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const dirLabel = dirs[Math.round(rounded / 45) % 8];
    headingDegEl.textContent = `${String(rounded).padStart(3, "0")}° ${dirLabel}`;
  },

  setZoomDisplay(zoomValue, tier) {
    const label = `${zoomValue.toFixed(1)}x`;
    zoomValEl.textContent = label;
    btnZoom.textContent = `Zoom: ${label}`;
    reticleEl.classList.remove("zoom-1", "zoom-2", "zoom-3");
    reticleEl.classList.add(`zoom-${tier}`);
    scopeVignetteEl.classList.toggle("active", zoomValue > 1.05);
  },

  triggerReticleRecoil() {
    reticleEl.classList.add("recoil");
    clearTimeout(recoilTimer);
    recoilTimer = setTimeout(() => {
      reticleEl.classList.remove("recoil");
    }, 85);
  },

  flashHitmarker(isKill) {
    hitmarkerEl.classList.remove("flash", "kill");
    // Force restart transition
    void hitmarkerEl.offsetWidth;
    hitmarkerEl.classList.add("flash");
    if (isKill) {
      hitmarkerEl.classList.add("kill");
    }
    clearTimeout(hitmarkerTimer);
    hitmarkerTimer = setTimeout(() => {
      hitmarkerEl.classList.remove("flash", "kill");
    }, 150);
  },

  showWaveBanner(text) {
    waveBannerEl.textContent = text;
    waveBannerEl.classList.add("show");
    clearTimeout(waveBannerTimer);
    waveBannerTimer = setTimeout(() => {
      waveBannerEl.classList.remove("show");
    }, 2200);
  },

  spawnPopup(x, y, text, kind = "normal") {
    const el = document.createElement("div");
    el.className = `hit-popup ${kind}`;
    el.textContent = text;
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    hitPopupsEl.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 820);
  },

  renderEdgeArrows(arrows) {
    for (let i = 0; i < arrows.length; i++) {
      const a = arrows[i];
      const node = getArrowNode(i);
      node.className = a.cls ? `edge-arrow ${a.cls}` : "edge-arrow";
      node.style.display = "block";
      node.style.left = `${a.x.toFixed(1)}px`;
      node.style.top = `${a.y.toFixed(1)}px`;
      node.style.transform = `translate(-50%, -50%) rotate(${a.deg.toFixed(1)}deg)`;
    }
    for (let i = arrows.length; i < arrowPool.length; i++) {
      arrowPool[i].style.display = "none";
    }
  },
};

const gyro = new GyroAimController();
const audio = new SpatialAudioEngine();
const game = new DuckShooterGame({ canvas, gyro, audio, ui: uiBridge });

new InputManager({
  onFire: () => game.fire(),
  onZoomStep: (dir) => game.stepZoom(dir),
  onRecenter: () => gyro.recenter(),
  onDragDelta: (dx, dy) => gyro.applyDragDelta(dx, dy),
  isGyroActive: () => gyro.hasGyro,
  onLog: (text) => {
    diagMouseEl.textContent = `MOUSE LOG: ${text}`;
  },
});

async function enterFullscreenLandscape() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    }
  } catch {
    // Fullscreen can be declined on some webviews/desktop browsers
  }

  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock("landscape");
    }
  } catch {
    // Orientation lock is only supported in fullscreen on Android Chrome
  }
}

let activeTheme = "day";
let activeDifficulty = "medium";

function applyTheme(theme) {
  activeTheme = theme;
  game.setTheme(theme);
  btnTheme.textContent = theme === "day" ? "☀ Day" : "🌙 Dusk";
  btnTheme.classList.toggle("active", theme === "day");
  if (themeMetaEl) {
    themeMetaEl.content = theme === "day" ? "#1a6fe3" : "#0b1021";
  }
  themePills.forEach((pill) => {
    pill.classList.toggle("active", pill.dataset.theme === theme);
  });
}

function applyDifficulty(difficulty) {
  activeDifficulty = difficulty;
  game.setDifficulty(difficulty);
  difficultyPills.forEach((pill) => {
    pill.classList.toggle("active", pill.dataset.difficulty === difficulty);
  });
}

function setPauseState(paused) {
  game.setPaused(paused);
  pauseOverlayEl.classList.toggle("hidden", !paused);
  btnPause.classList.toggle("active", paused);
  if (paused) {
    const acc = game.shots > 0 ? Math.round((game.hits / game.shots) * 100) : 100;
    pauseSummaryEl.textContent = `Wave ${game.wave} • Score ${game.score} • ${acc}% Acc`;
  }
}

themePills.forEach((pill) => {
  pill.addEventListener("click", () => applyTheme(pill.dataset.theme));
});

difficultyPills.forEach((pill) => {
  pill.addEventListener("click", () => applyDifficulty(pill.dataset.difficulty));
});

btnStart.addEventListener("click", async () => {
  startStatus.textContent = "Activating spatial audio, fullscreen & sensors...";
  audio.unlock();
  await enterFullscreenLandscape();

  const gyroResult = await gyro.start();
  if (!gyroResult.granted) {
    startStatus.textContent = `Gyro status: ${gyroResult.reason} (drag-look fallback active)`;
  }

  setTimeout(() => {
    gyro.recenter();
  }, 150);

  startOverlay.classList.add("hidden");
  hud.classList.remove("hidden");
  setPauseState(false);
  game.setDifficulty(activeDifficulty);
  game.start();
});

btnRecenter.addEventListener("click", () => {
  gyro.recenter();
  audio.playZoomClick(1.2);
});

let seatedBoost = false;
btnAimMode.addEventListener("click", () => {
  seatedBoost = !seatedBoost;
  gyro.setYawScale(seatedBoost ? 1.8 : 1.0);
  btnAimMode.textContent = seatedBoost ? "Mode: Seated 1.8x" : "Mode: 1:1 Room";
  btnAimMode.classList.toggle("active", seatedBoost);
});

btnZoom.addEventListener("click", () => {
  game.stepZoom(1);
});

let audioOn = true;
btnAudio.addEventListener("click", () => {
  audioOn = !audioOn;
  audio.setEnabled(audioOn);
  btnAudio.textContent = audioOn ? "Audio: ON" : "Audio: MUTED";
  btnAudio.classList.toggle("active", !audioOn);
});

btnTheme.addEventListener("click", () => {
  applyTheme(activeTheme === "dusk" ? "day" : "dusk");
});

btnFullscreen.addEventListener("click", async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen().catch(() => {});
  } else {
    await enterFullscreenLandscape();
  }
});

document.addEventListener("fullscreenchange", () => {
  btnFullscreen.textContent = document.fullscreenElement ? "✕ Exit Full" : "⛶ Fullscreen";
});

btnDiag.addEventListener("click", () => {
  const show = diagPanelEl.classList.toggle("hidden");
  btnDiag.classList.toggle("active", !show);
});

btnPause.addEventListener("click", () => {
  if (!game.running) return;
  setPauseState(!game.paused);
});

btnResume.addEventListener("click", () => {
  setPauseState(false);
});

btnRestart.addEventListener("click", () => {
  setPauseState(false);
  game.setDifficulty(activeDifficulty);
  game.start();
});

btnBack.addEventListener("click", () => {
  setPauseState(false);
  game.stop();
  hud.classList.add("hidden");
  startOverlay.classList.remove("hidden");
  startStatus.textContent = "Ready — choose sky & difficulty, then tap Play.";
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && game.running && !game.paused) {
    setPauseState(true);
  }
});

// Initialize default theme & difficulty
applyTheme(activeTheme);
applyDifficulty(activeDifficulty);

// Update HTTPS badge immediately
diagSecureEl.textContent = gyro.isSecure ? "HTTPS: SECURE" : "HTTPS: BLOCKED (HTTP)";
diagSecureEl.className = gyro.isSecure ? "diag-badge ok" : "diag-badge err";

// Main Render Loop
let lastTime = performance.now();
let lastDiagUpdate = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  game.update(dt);

  if (!diagPanelEl.classList.contains("hidden") && now - lastDiagUpdate > 140) {
    lastDiagUpdate = now;
    if (gyro.hasGyro) {
      const stale = now - gyro.lastEventTime > 600;
      diagGyroEl.textContent = stale
        ? `GYRO: STALE (${gyro.eventCount})`
        : `GYRO: LIVE (${gyro.eventCount})`;
      diagGyroEl.className = stale ? "diag-badge warn" : "diag-badge ok";
    } else {
      diagGyroEl.textContent = gyro.isSecure
        ? "GYRO: NO DATA (DRAG FALLBACK)"
        : "GYRO: NEEDS HTTPS";
      diagGyroEl.className = "diag-badge warn";
    }

    diagAnglesEl.textContent = `YAW ${Math.round(gyro.headingDeg)}° | PITCH ${Math.round(
      gyro.pitchDeg
    )}°`;
    diagFpsEl.textContent = `FPS: ${game.currentFps}`;
  }
}

uiBridge.setZoomDisplay(ZOOM_LEVELS[0], 1);
requestAnimationFrame(animate);
