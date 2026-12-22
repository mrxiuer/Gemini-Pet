import { PetRigRenderer } from "/pet/rig-renderer.js";

const params = new URLSearchParams(window.location.search);
const TOKEN = params.get("token") || "";

const rootEl = document.getElementById("pet-root");
const bubbleWrapEl = document.getElementById("bubble-wrap");
const bubbleEl = document.getElementById("pet-bubble");
const badgeEl = document.getElementById("pet-badge");
const spriteBoxEl = document.getElementById("sprite-box");
const canvasEl = document.getElementById("pet-canvas");
const vidA = document.getElementById("vid-a");
const vidB = document.getElementById("vid-b");
const particlesEl = document.getElementById("pet-particles");
const ctxMenuEl = document.getElementById("ctx-menu");

const MOODS = ["idle", "thinking", "working", "reading", "alert", "error", "sleep", "happy", "drag"];
const BADGE_CFG = {
  "!": { text: "!", cls: "badge-alert" },
  "?": { text: "?", cls: "badge-question" },
  spark: { text: "✦", cls: "badge-spark" },
  heart: { text: "♥", cls: "badge-heart" },
  zzz: { text: "Zzz", cls: "badge-zzz" },
  err: { text: "!", cls: "badge-err" },
};

let currentSettings = {
  visible: true,
  alwaysOnTop: true,
  onlyWhenAntigravityActive: false,
  scale: 1.0,
  showBubbles: true,
  showStatusBadge: true,
  enablePhysics: true,
  enableAutoPatrol: true,
};
let currentState = {
  mood: "idle",
  badge: "",
  bubble: "",
  unreadAlert: false,
  statusDetail: "等待任务中",
};

// ==================== WebGL Multi-Zone Rig Renderer ====================

const rig = new PetRigRenderer(canvasEl);
for (const m of MOODS) {
  rig.loadSprite(m, `/sprites/${m}.png`);
}

// ==================== Double-Buffered Multi-Clip Weighted Random Video Engine ====================

let videoManifest = {};
let clipsByMood = {};
let activeVid = vidA;
let standbyVid = vidB;
let activeVideoMood = "";
let lastClipUrlByMood = new Map();
let isUsingVideo = false;
let currentFacing = 1;
let playSeq = 0;

function applyMediaData(data) {
  if (!data) return;
  videoManifest = data.manifest || {};
  clipsByMood = data.clipsByMood || {};
}

async function refreshVideoManifest() {
  try {
    const res = await fetch(`/api/media-manifest?token=${encodeURIComponent(TOKEN)}`);
    if (!res.ok) return;
    applyMediaData(await res.json());
  } catch {
    // ignore
  }
}

function pickWeightedClip(moodKey) {
  const list = clipsByMood[moodKey];
  if (!list || list.length === 0) {
    const urls = videoManifest[moodKey];
    if (!urls || urls.length === 0) return null;
    return { url: urls[Math.floor(Math.random() * urls.length)], weight: 1 };
  }
  if (list.length === 1) return list[0];

  // 避免连续两次播同一段视频（增强鲜活度，像 dsh-pet 随机权重池）
  const lastUrl = lastClipUrlByMood.get(moodKey);
  const pool = list.filter((item) => item.url !== lastUrl);
  const candidates = pool.length > 0 ? pool : list;

  const totalW = candidates.reduce((acc, item) => acc + (item.weight || 1), 0);
  let r = Math.random() * totalW;
  for (const item of candidates) {
    r -= item.weight || 1;
    if (r <= 0) return item;
  }
  return candidates[candidates.length - 1];
}

function waitForFirstPaintedFrame(videoEl, cb) {
  let called = false;
  const done = () => {
    if (called) return;
    called = true;
    cb();
  };
  if (typeof videoEl.requestVideoFrameCallback === "function") {
    videoEl.requestVideoFrameCallback(() => {
      requestAnimationFrame(done);
    });
    // Fallback safety timer in case callback doesn't fire
    setTimeout(done, 180);
  } else {
    requestAnimationFrame(() => requestAnimationFrame(done));
  }
}

function isSafeAnimationClipUrl(url) {
  if (typeof url !== "string" || !url.startsWith("/animations/")) return false;
  if (/[\\?#\x00-\x1f\x7f]/.test(url)) return false;
  const rel = url.slice("/animations/".length);
  const segments = rel.split("/");
  if (segments.length < 2) return false;
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") return false;
    let decoded;
    try {
      decoded = decodeURIComponent(seg);
    } catch {
      return false;
    }
    if (!decoded || decoded === "." || decoded === ".." || decoded.includes("/") || decoded.includes("\\")) {
      return false;
    }
  }
  try {
    const resolved = new URL(url, window.location.origin);
    if (resolved.origin !== window.location.origin) return false;
    if (!resolved.pathname.startsWith("/animations/")) return false;
  } catch {
    return false;
  }
  return true;
}

function playSpecificClip(url, moodKey, singleLoop = false, onOneShotDone = null, playbackRate = 1.0) {
  if (!isSafeAnimationClipUrl(url)) return;
  const seq = ++playSeq;
  const prevVid = activeVid;
  const next = standbyVid;
  const rate = Number.isFinite(playbackRate) && playbackRate >= 0.5 && playbackRate <= 1.5 ? playbackRate : 1.0;

  // 如果当前正好就在循环播这一段，直接续播不重新加载（0 闪烁！）
  if (isUsingVideo && prevVid.dataset.clipUrl === url && singleLoop && !onOneShotDone) {
    prevVid.loop = true;
    prevVid.playbackRate = rate;
    prevVid.onended = null;
    prevVid.classList.toggle("flipped", currentFacing < 0);
    if (prevVid.paused) prevVid.play().catch(() => {});
    activeVideoMood = moodKey;
    return;
  }

  // 保持旧视频在底层 100% 不透明定格/续播，绝不在新帧真正上屏前隐藏旧画面！
  if (isUsingVideo) {
    prevVid.classList.remove("active");
    prevVid.classList.add("underlay");
  }

  next.onended = null;
  next.classList.remove("active", "underlay");
  next.classList.add("preloading");
  next.classList.toggle("flipped", currentFacing < 0);
  next.loop = singleLoop && !onOneShotDone;
  next.defaultPlaybackRate = rate;
  next.playbackRate = rate;
  next.dataset.clipUrl = url;
  next.src = url;

  const commitSwap = () => {
    if (seq !== playSeq) return;
    // 新视频首帧已真正在 GPU 合成完毕，瞬间置顶覆盖旧视频（0 透明度塌陷、0 黑闪！）
    next.classList.remove("underlay", "preloading");
    next.classList.add("active");
    canvasEl.classList.add("hidden");
    rig.setActive(false);

    activeVid = next;
    standbyVid = prevVid;
    isUsingVideo = true;
    activeVideoMood = moodKey;
    lastClipUrlByMood.set(moodKey, url);

    // 等下一帧确保新图层完全覆盖后，再悄无声息卸载底层旧视频
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (seq !== playSeq) return;
        prevVid.classList.remove("active", "underlay", "preloading");
        prevVid.pause();
        prevVid.onended = null;
      });
    });

    if (typeof onOneShotDone === "function") {
      next.onended = () => {
        if (seq !== playSeq) return;
        onOneShotDone();
      };
    } else if (!singleLoop) {
      next.onended = () => {
        if (seq !== playSeq) return;
        if (activeVideoMood === moodKey) showVideoClipFor(moodKey);
      };
    } else {
      next.onended = null;
    }
  };

  let started = false;
  const startPlay = () => {
    if (started || seq !== playSeq) return;
    started = true;
    const p = next.play();
    const afterPlay = () => {
      if (seq !== playSeq) return;
      waitForFirstPaintedFrame(next, commitSwap);
    };
    if (p && typeof p.then === "function") {
      p.then(afterPlay).catch(afterPlay);
    } else {
      afterPlay();
    }
  };

  next.addEventListener("canplay", startPlay, { once: true });
  next.load();
  if (next.readyState >= 3) startPlay();
}

function showVideoClipFor(moodKey) {
  const urls = videoManifest[moodKey];
  if (!urls || urls.length === 0) {
    // Fall back cleanly to WebGL rigged canvas
    if (isUsingVideo) {
      playSeq++;
      isUsingVideo = false;
      activeVideoMood = "";
      vidA.classList.remove("active", "underlay");
      vidB.classList.remove("active", "underlay");
      vidA.pause();
      vidB.pause();
      canvasEl.classList.remove("hidden");
      rig.setActive(true);
    }
    return false;
  }

  const chosen = pickWeightedClip(moodKey);
  if (!chosen) return false;
  // walk 与 drag 在单次漫游/拖拽期间稳定循环同一段，下次触发再随机换段
  const shouldLoopSingle = urls.length === 1 || moodKey === "walk" || moodKey === "drag";
  playSpecificClip(chosen.url, moodKey, shouldLoopSingle, null, chosen.speed || 1.0);
  return true;
}

// ==================== Native Swift Bridge Helpers ====================

function postNative(payload) {
  try {
    window.webkit?.messageHandlers?.petHost?.postMessage(payload);
  } catch {
    // standalone browser preview
  }
}

async function apiPost(path, body) {
  try {
    await fetch(`${path}?token=${encodeURIComponent(TOKEN)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pet-Token": TOKEN,
      },
      body: JSON.stringify(body || {}),
    });
  } catch {
    // ignore
  }
}

// ==================== Particles ====================

function spawnParticle(char, color, { x = 50, y = 42, dx = 0, dy = -42, rot = 12, dur = 1.25 } = {}) {
  const node = document.createElement("span");
  node.className = "particle";
  node.textContent = char;
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
  node.style.color = color;
  node.style.setProperty("--dx", `${dx}px`);
  node.style.setProperty("--dy", `${dy}px`);
  node.style.setProperty("--rot", `${rot}deg`);
  node.style.setProperty("--dur", `${dur}s`);
  particlesEl.appendChild(node);
  setTimeout(() => node.remove(), Math.round(dur * 1000) + 80);
}

function burstPetParticles() {
  const colors = ["#ff6ea9", "#ff93c4", "#a98bff", "#ffd166"];
  const glyphs = ["♥", "✦", "♥", "★"];
  for (let i = 0; i < 5; i++) {
    const angle = -65 + i * 32 + (Math.random() * 14 - 7);
    const rad = (angle * Math.PI) / 180;
    setTimeout(() => {
      spawnParticle(glyphs[i % glyphs.length], colors[i % colors.length], {
        x: 42 + Math.random() * 20,
        y: 22 + Math.random() * 14,
        dx: Math.round(Math.sin(rad) * 34),
        dy: Math.round(-Math.cos(rad) * 44 - 10),
        rot: Math.round(Math.random() * 34 - 17),
        dur: 1.05 + Math.random() * 0.35,
      });
    }, i * 55);
  }
}

let ambientTimer = null;
function syncAmbientParticles(mood) {
  clearInterval(ambientTimer);
  ambientTimer = null;
  if (mood === "working") {
    ambientTimer = setInterval(() => {
      const glyphs = ["✦", "✧", "‹›"];
      const colors = ["#9b8cff", "#6ecbff", "#f2a4ff"];
      const idx = Math.floor(Math.random() * glyphs.length);
      spawnParticle(glyphs[idx], colors[idx], {
        x: 56 + Math.random() * 22,
        y: 48 + Math.random() * 10,
        dx: Math.round(Math.random() * 20 - 10),
        dy: -32 - Math.round(Math.random() * 14),
        rot: Math.round(Math.random() * 24 - 12),
        dur: 1.4,
      });
    }, 1150);
  } else if (mood === "sleep") {
    ambientTimer = setInterval(() => {
      spawnParticle("Z", "#8f84dc", {
        x: 62 + Math.random() * 12,
        y: 24 + Math.random() * 8,
        dx: 12 + Math.round(Math.random() * 10),
        dy: -38,
        rot: 10,
        dur: 1.9,
      });
    }, 1600);
  }
}

// ==================== Autonomous Idle Life Scheduler (Roaming + Micro-Routines) ====================

let isWalking = false;
let localOverrideMood = "";
let localOverrideTimer = null;
let autonomyTimer = null;

function clearLocalOverride() {
  clearTimeout(localOverrideTimer);
  localOverrideTimer = null;
  localOverrideMood = "";
}

function applyVisualMood(effectiveMood) {
  const key = isWalking && videoManifest.walk?.length ? "walk" : effectiveMood;
  rig.setMood(effectiveMood);
  showVideoClipFor(key);
}

function startManualWalk() {
  if (dragging || airborne) return;
  clearLocalOverride();
  isWalking = true;
  rig.setWalking(true);
  applyVisualMood("idle");
  const dir = Math.random() < 0.5 ? -1 : 1;
  const dist = 130 + Math.round(Math.random() * 210);
  const speed = 48 + Math.round(Math.random() * 22);
  postNative({ type: "walkStart", dir, distance: dist, speed });
}

function stopLocalWalk() {
  if (!isWalking) return;
  isWalking = false;
  currentFacing = 1;
  rig.setWalking(false);
  vidA.classList.remove("flipped");
  vidB.classList.remove("flipped");
  postNative({ type: "walkStop" });
}

function scheduleAutonomy() {
  clearTimeout(autonomyTimer);
  const nextDelay = 12000 + Math.round(Math.random() * 16000);
  autonomyTimer = setTimeout(() => {
    scheduleAutonomy();
    if (
      dragging ||
      airborne ||
      isWalking ||
      !currentSettings.visible ||
      currentState.mood !== "idle" ||
      currentState.unreadAlert ||
      !ctxMenuEl.classList.contains("hidden")
    ) {
      return;
    }

    const hasWalkVideo = Boolean(videoManifest.walk && videoManifest.walk.length > 0);
    const idleClipCount = videoManifest.idle ? videoManifest.idle.length : 0;
    const r = Math.random();
    if (currentSettings.enableAutoPatrol && hasWalkVideo && r < 0.55) {
      // Only stroll across screen when auto-patrol is enabled and a walking clip is loaded
      startManualWalk();
    } else if (idleClipCount < 2) {
      // 仅在无多段待机透明视频（纯静态立绘回退模式）时，才借用 reading / thinking 增加活跃感；
      // 拥有多段真实 idle 透明视频时，由 idle 动作池自身无缝轮播，不越权抢占 reading / thinking！
      if (r < 0.55) {
        localOverrideMood = "reading";
        applyVisualMood("reading");
        localOverrideTimer = setTimeout(() => {
          localOverrideMood = "";
          if (currentState.mood === "idle") applyVisualMood("idle");
        }, 6000);
      } else {
        localOverrideMood = "thinking";
        applyVisualMood("thinking");
        localOverrideTimer = setTimeout(() => {
          localOverrideMood = "";
          if (currentState.mood === "idle") applyVisualMood("idle");
        }, 4500);
      }
    }
  }, nextDelay);
}

// ==================== Snapshot Rendering ====================

let lastMood = "";
function renderSnapshot(snapshot) {
  if (!snapshot) return;
  if (snapshot.settings) currentSettings = { ...currentSettings, ...snapshot.settings };
  if (snapshot.state) currentState = { ...currentState, ...snapshot.state };

  const mood = MOODS.includes(currentState.mood) ? currentState.mood : "idle";

  // Non-idle server events cancel casual walking/micro-routines immediately
  if (mood !== "idle") {
    clearLocalOverride();
    if (isWalking) stopLocalWalk();
  }

  for (const m of MOODS) rootEl.classList.remove(`mood-${m}`);
  rootEl.classList.add(`mood-${mood}`);

  const effectiveMood = mood === "idle" && localOverrideMood ? localOverrideMood : mood;
  if (mood !== lastMood) {
    applyVisualMood(effectiveMood);
    syncAmbientParticles(mood);
    if (mood === "happy") burstPetParticles();
    lastMood = mood;
  }

  // Status badge
  const badgeKey = currentState.badge || "";
  const badgeInfo = currentSettings.showStatusBadge ? BADGE_CFG[badgeKey] : null;
  badgeEl.className = "";
  if (badgeInfo) {
    badgeEl.textContent = badgeInfo.text;
    badgeEl.classList.add(badgeInfo.cls);
  } else {
    badgeEl.classList.add("hidden");
  }

  // Speech bubble
  const text = currentSettings.showBubbles ? (currentState.bubble || "").trim() : "";
  if (text) {
    bubbleEl.textContent = text;
    bubbleWrapEl.classList.remove("hidden");
  } else {
    bubbleWrapEl.classList.add("hidden");
  }

  postNative({
    type: "syncSnapshot",
    settings: currentSettings,
    state: currentState,
  });
}

// ==================== SSE Live Stream ====================

let es = null;
function connectStream() {
  if (es) es.close();
  es = new EventSource(`/api/stream?token=${encodeURIComponent(TOKEN)}`);
  es.addEventListener("snapshot", (ev) => {
    try {
      renderSnapshot(JSON.parse(ev.data));
    } catch {
      // ignore
    }
  });
  es.addEventListener("media", (ev) => {
    try {
      applyMediaData(JSON.parse(ev.data));
      applyVisualMood(currentState.mood || "idle");
    } catch {
      // ignore
    }
  });
  es.addEventListener("play-clip", (ev) => {
    try {
      const data = JSON.parse(ev.data);
      if (data && isSafeAnimationClipUrl(data.url)) {
        const moodKey = data.mood || currentState.mood || "idle";
        // 点播只播一遍，播完自动切回当前真实状态（避免卡死在单段循环视频里）
        playSpecificClip(data.url, moodKey, false, () => {
          applyVisualMood(currentState.mood || "idle");
        }, data.speed || 1.0);
      }
    } catch {
      // ignore
    }
  });
  es.onerror = () => {
    es.close();
    setTimeout(connectStream, 2000);
  };
}

refreshVideoManifest().then(() => {
  connectStream();
  scheduleAutonomy();
});

// ==================== Native Swift Callbacks ====================

window.__petCursorOffset = (nx, ny) => {
  rig.setCursorOffset(nx, ny);
};

window.__petDragVelocity = (vx) => {
  rig.setDragVelocity(vx);
};

window.__petWalkDir = (dir) => {
  currentFacing = dir < 0 ? -1 : 1;
  rig.setFacing(currentFacing);
  vidA.classList.toggle("flipped", currentFacing < 0);
  vidB.classList.toggle("flipped", currentFacing < 0);
};

window.__petWalkDone = () => {
  isWalking = false;
  currentFacing = 1;
  rig.setWalking(false);
  vidA.classList.remove("flipped");
  vidB.classList.remove("flipped");
  applyVisualMood(currentState.mood || "idle");
};

let airborne = false;
window.__petNativeDragEnded = (startedPhysics) => {
  dragging = false;
  pointerDown = false;
  rig.setDragging(false);
  if (startedPhysics) {
    airborne = true;
    rootEl.classList.add("is-airborne");
    rig.setAirborne(true);
  } else {
    airborne = false;
    rootEl.classList.remove("is-airborne");
    rig.setAirborne(false);
    rig.triggerLanding(0.5);
    apiPost("/api/interact", { action: "drag-end" });
  }
};

window.__petPhysicsEvent = (kind, impactSpeed = 0) => {
  if (kind === "wall" || kind === "bounce") {
    rig.triggerLanding(Math.min(1.2, Math.max(0.4, impactSpeed / 700)));
    spawnParticle("✦", "#ffd166", { x: 50, y: 80, dx: Math.round(Math.random() * 26 - 13), dy: -22, dur: 0.7 });
  } else if (kind === "land") {
    airborne = false;
    rootEl.classList.remove("is-airborne");
    rig.setAirborne(false);
    rig.triggerLanding(0.85);
    apiPost("/api/interact", { action: "drag-end" });
  }
};

// ==================== Pointer Interactions (Pet / Poke / Rub / Drag / Throw) ====================

let pointerDown = false;
let dragging = false;
let downX = 0;
let downY = 0;
let rapidClicks = [];

let lastRubX = null;
let lastRubDir = 0;
let rubFlips = 0;
let lastRubReset = 0;
let lastRubTrigger = 0;

spriteBoxEl.addEventListener("pointermove", (e) => {
  if (pointerDown && !dragging) {
    const dist = Math.hypot(e.screenX - downX, e.screenY - downY);
    if (dist > 5) {
      dragging = true;
      hideContextMenu();
      clearLocalOverride();
      stopLocalWalk();
      rig.setDragging(true);
      applyVisualMood("drag");
      apiPost("/api/interact", { action: "drag-start" });
      postNative({ type: "dragStart" });
    }
    return;
  }
  if (dragging) {
    postNative({ type: "dragMove" });
    return;
  }

  // Headpat rub detection in top half
  const rect = spriteBoxEl.getBoundingClientRect();
  const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
  if (relY < 0.52) {
    const now = Date.now();
    if (now - lastRubReset > 750) {
      rubFlips = 0;
      lastRubDir = 0;
    }
    if (lastRubX !== null && Math.abs(e.clientX - lastRubX) > 6) {
      const dir = e.clientX > lastRubX ? 1 : -1;
      if (lastRubDir !== 0 && dir !== lastRubDir) {
        rubFlips += 1;
        lastRubReset = now;
      }
      lastRubDir = dir;
      lastRubX = e.clientX;
      if (rubFlips >= 3 && now - lastRubTrigger > 2600) {
        lastRubTrigger = now;
        rubFlips = 0;
        stopLocalWalk();
        rig.triggerBoop(0.95);
        burstPetParticles();
        apiPost("/api/interact", { action: "pet" });
      }
    } else if (lastRubX === null) {
      lastRubX = e.clientX;
    }
  }
});

spriteBoxEl.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  hideContextMenu();
  pointerDown = true;
  dragging = false;
  downX = e.screenX;
  downY = e.screenY;
});

window.addEventListener("pointerup", (e) => {
  if (!pointerDown) return;
  const wasDragging = dragging;
  pointerDown = false;

  if (wasDragging) {
    postNative({ type: "dragEnd" });
    return;
  }

  if (e.button !== 0) return;
  stopLocalWalk();
  if (currentState.unreadAlert || currentState.mood === "alert") {
    rig.triggerBoop(0.8);
    apiPost("/api/interact", { action: "dismiss-alert" });
    postNative({ type: "focusAntigravity" });
    return;
  }

  const now = Date.now();
  rapidClicks = rapidClicks.filter((t) => now - t < 1600);
  rapidClicks.push(now);

  rig.triggerBoop(0.85);
  if (rapidClicks.length >= 4) {
    rapidClicks = [];
    apiPost("/api/interact", { action: "poke" });
  } else {
    burstPetParticles();
    apiPost("/api/interact", { action: "pet" });
  }
});

spriteBoxEl.addEventListener("dblclick", (e) => {
  e.preventDefault();
  postNative({ type: "focusAntigravity" });
  if (currentState.unreadAlert) {
    apiPost("/api/interact", { action: "dismiss-alert" });
  }
});

badgeEl.addEventListener("click", (e) => {
  e.stopPropagation();
  rig.triggerBoop(0.8);
  if (currentState.unreadAlert || currentState.badge === "!") {
    apiPost("/api/interact", { action: "dismiss-alert" });
    postNative({ type: "focusAntigravity" });
  } else {
    burstPetParticles();
    apiPost("/api/interact", { action: "pet" });
  }
});

bubbleEl.addEventListener("click", (e) => {
  e.stopPropagation();
  if (currentState.unreadAlert) {
    apiPost("/api/interact", { action: "dismiss-alert" });
    postNative({ type: "focusAntigravity" });
  }
});

// ==================== Context Menu ====================

function hideContextMenu() {
  ctxMenuEl.classList.add("hidden");
}

rootEl.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  stopLocalWalk();
  ctxMenuEl.classList.remove("hidden");
  const mw = ctxMenuEl.offsetWidth || 154;
  const mh = ctxMenuEl.offsetHeight || 220;
  const x = Math.max(6, Math.min(window.innerWidth - mw - 6, e.clientX));
  const y = Math.max(6, Math.min(window.innerHeight - mh - 6, e.clientY));
  ctxMenuEl.style.left = `${x}px`;
  ctxMenuEl.style.top = `${y}px`;
});

window.addEventListener("click", (e) => {
  if (!ctxMenuEl.contains(e.target)) hideContextMenu();
});

ctxMenuEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  hideContextMenu();

  const preview = btn.dataset.preview;
  if (preview) {
    apiPost("/api/interact", { action: "preview", mood: preview });
    return;
  }

  const cmd = btn.dataset.cmd;
  if (cmd === "pet") {
    rig.triggerBoop(0.9);
    burstPetParticles();
    apiPost("/api/interact", { action: "pet" });
  } else if (cmd === "walk") {
    startManualWalk();
  } else if (cmd === "control") {
    postNative({ type: "openControlCenter" });
  } else if (cmd === "focus") {
    postNative({ type: "focusAntigravity" });
  } else if (cmd === "resetPos") {
    postNative({ type: "resetPosition" });
  } else if (cmd === "hide") {
    postNative({ type: "hidePet" });
  }
});
