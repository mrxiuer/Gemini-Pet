(() => {
  const token = new URLSearchParams(window.location.search).get("token") || "";

  const MOOD_LABELS = {
    idle: "待机",
    thinking: "思考中",
    working: "干活中",
    reading: "查阅资料",
    alert: "有提醒 (!)",
    error: "遇到报错",
    sleep: "打盹中",
    happy: "开心被摸头",
    drag: "被拎起来",
  };

  const els = {
    sprite: document.getElementById("preview-sprite"),
    badge: document.getElementById("preview-badge"),
    overlayPill: document.getElementById("overlay-pill"),
    statusDetail: document.getElementById("status-detail"),
    moodChip: document.getElementById("mood-chip"),
    petCountChip: document.getElementById("pet-count-chip"),
    toggleVisible: document.getElementById("toggle-visible"),
    pinMode: document.getElementById("pin-mode"),
    rangeScale: document.getElementById("range-scale"),
    scaleValue: document.getElementById("scale-value"),
    toggleBubbles: document.getElementById("toggle-bubbles"),
    toggleBadge: document.getElementById("toggle-badge"),
    togglePhysics: document.getElementById("toggle-physics"),
    togglePatrol: document.getElementById("toggle-patrol"),
    toggleDnd: document.getElementById("toggle-dnd"),
    selectSleep: document.getElementById("select-sleep"),
    moodGrid: document.getElementById("mood-grid"),
    btnPet: document.getElementById("btn-pet"),
    btnResetPos: document.getElementById("btn-reset-pos"),
    btnRestart: document.getElementById("btn-restart"),
    btnRescanMedia: document.getElementById("btn-rescan-media"),
    videoLibrary: document.getElementById("video-library"),
  };

  async function sidecarFetch(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body) headers.set("Content-Type", "application/json");
    if (token) headers.set("X-Sidecar-Token", token);
    const res = await fetch(path, { ...options, headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  let latestMood = "";
  function render(data) {
    if (!data) return;
    const settings = data.settings || {};
    const state = data.state || {};
    const mood = state.mood || "idle";

    if (mood !== latestMood) {
      els.sprite.src = `/sprites/${mood}.png`;
      latestMood = mood;
    }

    if (state.badge === "!" || state.unreadAlert) {
      els.badge.textContent = "!";
      els.badge.classList.remove("hidden");
    } else if (state.badge === "?") {
      els.badge.textContent = "?";
      els.badge.classList.remove("hidden");
    } else if (state.badge === "zzz") {
      els.badge.textContent = "Z";
      els.badge.classList.remove("hidden");
    } else {
      els.badge.classList.add("hidden");
    }

    els.statusDetail.textContent = state.statusDetail || "等待任务中";
    els.moodChip.textContent = `状态：${MOOD_LABELS[mood] || mood}`;
    els.petCountChip.textContent = `♥ 摸头 ${state.petCount || 0} 次`;

    if (settings.visible === false) {
      els.overlayPill.textContent = "桌宠已隐藏";
      els.overlayPill.className = "status-pill hidden-mode";
    } else if (data.overlayRunning === false) {
      els.overlayPill.textContent = "等待悬浮窗启动";
      els.overlayPill.className = "status-pill hidden-mode";
    } else {
      els.overlayPill.textContent = "桌宠运行中";
      els.overlayPill.className = "status-pill online";
    }

    els.toggleVisible.checked = settings.visible !== false;
    els.toggleBubbles.checked = settings.showBubbles !== false;
    els.toggleBadge.checked = settings.showStatusBadge !== false;
    if (els.togglePhysics) els.togglePhysics.checked = settings.enablePhysics !== false;
    if (els.togglePatrol) els.togglePatrol.checked = settings.enableAutoPatrol !== false;
    els.toggleDnd.checked = Boolean(settings.dndMode);

    const scale = Number(settings.scale || 1.0);
    if (document.activeElement !== els.rangeScale) {
      els.rangeScale.value = String(scale);
    }
    els.scaleValue.textContent = `${Math.round(scale * 100)}%`;

    const sleepSec = String(settings.idleSleepSeconds || 180);
    if (els.selectSleep.value !== sleepSec && [...els.selectSleep.options].some((o) => o.value === sleepSec)) {
      els.selectSleep.value = sleepSec;
    }

    const activePin = settings.onlyWhenAntigravityActive ? "antigravity" : "desktop";
    els.pinMode.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === activePin);
    });

    els.moodGrid.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mood === mood);
    });

    renderVideoLibrary(data.clipsByMood);
  }

  let lastLibSig = "";
  function renderVideoLibrary(clipsByMood) {
    if (!els.videoLibrary) return;
    const obj = clipsByMood || {};
    const sig = JSON.stringify(obj);
    if (sig === lastLibSig) return;
    lastLibSig = sig;

    const moods = Object.keys(obj);
    if (moods.length === 0) {
      els.videoLibrary.innerHTML = `<div class="row-desc">暂未导入透明视频（当前使用 WebGL 柔性骨骼渲染）。将 Google Flow 绿幕视频放进 <code>raw_videos/&lt;状态&gt;/</code> 并运行 <code>node scripts/build-videos.mjs</code> 即可热加载多段随机动画。</div>`;
      return;
    }

    const moodNames = { ...MOOD_LABELS, walk: "桌底走路漫游" };
    els.videoLibrary.innerHTML = "";
    for (const m of moods) {
      const list = obj[m] || [];
      const wrap = document.createElement("div");
      const title = document.createElement("div");
      title.className = "video-group-title";
      title.textContent = `${moodNames[m] || m}（${list.length} 段随机轮播）`;
      wrap.appendChild(title);

      const row = document.createElement("div");
      row.className = "video-clips-row";
      for (const clip of list) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "clip-btn";
        b.textContent = `▶ ${clip.name}`;
        b.title = `点击立即点播 ${clip.file}（权重 ${clip.weight}）`;
        b.addEventListener("click", () => {
          sidecarFetch("/api/play-clip", {
            method: "POST",
            body: JSON.stringify({ mood: m, url: clip.url, name: clip.name }),
          }).catch(() => {});
        });
        row.appendChild(b);
      }
      wrap.appendChild(row);
      els.videoLibrary.appendChild(wrap);
    }
  }

  async function refresh() {
    try {
      const data = await sidecarFetch("/api/status", { method: "GET" });
      render(data);
    } catch {
      // ignore transient error
    }
  }

  async function saveSettings(patch) {
    try {
      const data = await sidecarFetch("/api/settings", {
        method: "POST",
        body: JSON.stringify(patch),
      });
      render(data);
    } catch {
      // ignore
    }
  }

  async function triggerInteract(payload) {
    try {
      const data = await sidecarFetch("/api/interact", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      render(data);
    } catch {
      // ignore
    }
  }

  // Event bindings
  els.toggleVisible.addEventListener("change", () => {
    saveSettings({ visible: els.toggleVisible.checked });
  });

  els.toggleBubbles.addEventListener("change", () => {
    saveSettings({ showBubbles: els.toggleBubbles.checked });
  });

  els.toggleBadge.addEventListener("change", () => {
    saveSettings({ showStatusBadge: els.toggleBadge.checked });
  });

  els.togglePhysics?.addEventListener("change", () => {
    saveSettings({ enablePhysics: els.togglePhysics.checked });
  });

  els.togglePatrol?.addEventListener("change", () => {
    saveSettings({ enableAutoPatrol: els.togglePatrol.checked });
  });

  els.toggleDnd.addEventListener("change", () => {
    saveSettings({ dndMode: els.toggleDnd.checked });
  });

  els.selectSleep.addEventListener("change", () => {
    saveSettings({ idleSleepSeconds: Number(els.selectSleep.value) });
  });

  let scaleDebounce = null;
  els.rangeScale.addEventListener("input", () => {
    const val = Number(els.rangeScale.value);
    els.scaleValue.textContent = `${Math.round(val * 100)}%`;
    clearTimeout(scaleDebounce);
    scaleDebounce = setTimeout(() => saveSettings({ scale: val }), 60);
  });

  els.pinMode.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const onlyAg = btn.dataset.mode === "antigravity";
    saveSettings({ onlyWhenAntigravityActive: onlyAg, alwaysOnTop: true });
  });

  els.moodGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || !btn.dataset.mood) return;
    triggerInteract({ action: "preview", mood: btn.dataset.mood });
  });

  els.btnPet.addEventListener("click", () => {
    triggerInteract({ action: "pet" });
  });

  els.btnResetPos.addEventListener("click", async () => {
    try {
      const data = await sidecarFetch("/api/reset-position", { method: "POST", body: "{}" });
      render(data);
    } catch {
      // ignore
    }
  });

  els.btnRestart.addEventListener("click", async () => {
    try {
      await sidecarFetch("/api/restart-overlay", { method: "POST", body: "{}" });
      setTimeout(refresh, 600);
    } catch {
      // ignore
    }
  });

  els.btnRescanMedia?.addEventListener("click", async () => {
    try {
      await sidecarFetch("/api/rescan-media", { method: "POST", body: "{}" });
      setTimeout(refresh, 200);
    } catch {
      // ignore
    }
  });

  // Poll status every 1.2s for instant visual feedback in panel
  refresh();
  setInterval(refresh, 1200);
})();
