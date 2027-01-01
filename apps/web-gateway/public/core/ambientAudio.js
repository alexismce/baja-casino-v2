const AMBIENT_TRACK_SRC = "/assets/aistudio/Velvet_Stakes_ae9629ce.mp3";
const AMBIENT_ENABLED_KEY = "bc_ambient_enabled";
const AMBIENT_TIME_KEY = "bc_ambient_time";
const DEFAULT_AMBIENT_VOLUME = 0.45;
const FADE_DURATION_MS = 900;
const SVG_NS = "http://www.w3.org/2000/svg";

let controller = null;

function createSvgIcon(isPlaying) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const poly = document.createElementNS(SVG_NS, "polygon");
  poly.setAttribute("points", "11 5 6 9 2 9 2 15 6 15 11 19 11 5");
  svg.append(poly);

  if (isPlaying) {
    const wave1 = document.createElementNS(SVG_NS, "path");
    wave1.setAttribute("d", "M15.54 8.46a5 5 0 0 1 0 7.07");
    const wave2 = document.createElementNS(SVG_NS, "path");
    wave2.setAttribute("d", "M19.07 4.93a10 10 0 0 1 0 14.14");
    svg.append(wave1, wave2);
  } else {
    const line1 = document.createElementNS(SVG_NS, "line");
    line1.setAttribute("x1", "22");
    line1.setAttribute("y1", "9");
    line1.setAttribute("x2", "16");
    line1.setAttribute("y2", "15");
    const line2 = document.createElementNS(SVG_NS, "line");
    line2.setAttribute("x1", "16");
    line2.setAttribute("y1", "9");
    line2.setAttribute("x2", "22");
    line2.setAttribute("y2", "15");
    svg.append(line1, line2);
  }

  return svg;
}

function readStoredEnabled() {
  try {
    return localStorage.getItem(AMBIENT_ENABLED_KEY) !== "0";
  } catch {
    return true;
  }
}

function writeStoredEnabled(enabled) {
  try {
    localStorage.setItem(AMBIENT_ENABLED_KEY, enabled ? "1" : "0");
  } catch {}
}

function readStoredTime() {
  try {
    const val = Number(sessionStorage.getItem(AMBIENT_TIME_KEY));
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function writeStoredTime(time) {
  if (!Number.isFinite(time) || time < 0) return;
  try {
    sessionStorage.setItem(AMBIENT_TIME_KEY, String(time.toFixed(2)));
  } catch {}
}

function ensureController() {
  if (controller) return controller;

  const audio = document.createElement("audio");
  audio.id = "bc-ambient-audio";
  audio.src = AMBIENT_TRACK_SRC;
  audio.loop = true;
  audio.preload = "auto";
  audio.volume = 0;

  let enabled = readStoredEnabled();
  let gameMuted = false;
  let waitingForGesture = false;
  let fadeRaf = 0;
  let saveTimer = 0;
  const buttons = new Set();

  const savedTime = readStoredTime();
  if (savedTime > 0) {
    const restoreTime = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 1) {
        audio.currentTime = savedTime % audio.duration;
      }
    };
    if (audio.readyState >= 1) {
      restoreTime();
    } else {
      audio.addEventListener("loadedmetadata", restoreTime, { once: true });
    }
  }

  function cancelFade() {
    if (fadeRaf) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = 0;
    }
  }

  function fadeTo(targetVolume, onComplete) {
    cancelFade();
    const startVolume = audio.volume;
    const startTime = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / FADE_DURATION_MS);
      const next = startVolume + (targetVolume - startVolume) * progress;
      audio.volume = Math.max(0, Math.min(1, next));
      if (progress < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        fadeRaf = 0;
        if (typeof onComplete === "function") onComplete();
      }
    };
    fadeRaf = requestAnimationFrame(step);
  }

  function updateButton() {
    const isPlaying = !audio.paused && !audio.muted && enabled && !gameMuted;
    for (const buttonEl of buttons) {
      if (!buttonEl || !buttonEl.isConnected && buttons.size > 1) {
        if (buttonEl && !buttonEl.isConnected) buttons.delete(buttonEl);
        continue;
      }
      buttonEl.classList.toggle("is-playing", isPlaying);
      buttonEl.setAttribute("aria-pressed", String(isPlaying));
      buttonEl.setAttribute(
        "aria-label",
        isPlaying
          ? "Pause ambient soundtrack (Velvet Stakes)"
          : "Play ambient soundtrack (Velvet Stakes)",
      );
      buttonEl.title = isPlaying
        ? "Velvet Stakes — Ambient Music On (click to mute)"
        : waitingForGesture && enabled && !gameMuted
          ? "Click anywhere or here to start Velvet Stakes ambient music"
          : "Velvet Stakes — Ambient Music Off (click to play)";

      const label = document.createElement("span");
      label.className = "ambient-audio-label";
      label.textContent = isPlaying ? "Music On" : "Music";
      buttonEl.replaceChildren(createSvgIcon(isPlaying), label);
    }
  }

  function removeGestureListeners() {
    document.removeEventListener("pointerdown", onFirstGesture);
    document.removeEventListener("keydown", onFirstGesture);
  }

  function onFirstGesture(event) {
    if (event.target instanceof Element && event.target.closest(".btn-ambient-audio")) {
      return;
    }
    if (!enabled || gameMuted) {
      removeGestureListeners();
      return;
    }
    waitingForGesture = false;
    removeGestureListeners();
    void tryPlay();
  }

  function attachGestureListeners() {
    if (waitingForGesture) return;
    waitingForGesture = true;
    document.addEventListener("pointerdown", onFirstGesture, { passive: true });
    document.addEventListener("keydown", onFirstGesture);
  }

  async function tryPlay() {
    if (!enabled || gameMuted) {
      updateButton();
      return;
    }
    audio.muted = false;
    if (audio.volume < 0.15) {
      audio.volume = 0.15;
    }
    try {
      await audio.play().catch((err) => { console.warn('[ambientAudio play blocked]', err); throw err; });
      waitingForGesture = false;
      removeGestureListeners();
      fadeTo(DEFAULT_AMBIENT_VOLUME);
    } catch {
      attachGestureListeners();
    }
    updateButton();
  }

  function pauseSoft() {
    removeGestureListeners();
    waitingForGesture = false;
    if (audio.paused) {
      updateButton();
      return;
    }
    writeStoredTime(audio.currentTime);
    fadeTo(0, () => {
      if (!enabled || gameMuted) {
        audio.pause();
      }
      updateButton();
    });
    updateButton();
  }

  function toggle() {
    if (!audio.paused && enabled && !gameMuted) {
      enabled = false;
      writeStoredEnabled(false);
      pauseSoft();
    } else {
      enabled = true;
      gameMuted = false;
      writeStoredEnabled(true);
      void tryPlay();
    }
  }

  audio.addEventListener("play", updateButton);
  audio.addEventListener("pause", updateButton);
  audio.addEventListener("ended", updateButton);

  window.addEventListener("pagehide", () => {
    writeStoredTime(audio.currentTime);
  });

  saveTimer = window.setInterval(() => {
    if (!audio.paused) writeStoredTime(audio.currentTime);
  }, 2000);
  if (typeof saveTimer === "object" && typeof saveTimer.unref === "function") {
    saveTimer.unref();
  }

  window.addEventListener("bc:sound-mute", (event) => {
    gameMuted = Boolean(event?.detail?.muted);
    if (gameMuted) {
      pauseSoft();
    } else if (enabled) {
      void tryPlay();
    }
  });

  window.addEventListener("bc:auth-unlocked", () => {
    if (enabled && !gameMuted && audio.paused) {
      void tryPlay();
    } else {
      updateButton();
    }
  });

  document.body.append(audio);

  controller = {
    bindButton(el) {
      if (el) buttons.add(el);
      updateButton();
    },
    toggle,
    startIfEnabled() {
      if (enabled && !gameMuted) {
        void tryPlay();
      } else {
        updateButton();
      }
    },
    setMuted(muted) {
      gameMuted = Boolean(muted);
      if (gameMuted) {
        pauseSoft();
      } else if (enabled) {
        void tryPlay();
      }
    },
    get isPlaying() {
      return !audio.paused && !audio.muted && enabled && !gameMuted;
    },
  };

  window.ambientAudio = controller;
  return controller;
}

export function createAmbientAudioButton() {
  const ctrl = ensureController();
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = document.getElementById("btn-ambient-audio") ? "btn-ambient-audio-gate" : "btn-ambient-audio";
  btn.className = "btn btn-secondary btn-sm btn-ambient-audio";
  btn.addEventListener("click", () => ctrl.toggle());
  ctrl.bindButton(btn);
  ctrl.startIfEnabled();
  return btn;
}
