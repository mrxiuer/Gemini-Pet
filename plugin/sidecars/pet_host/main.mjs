/**
 * Antigravity Official Sidecar Host for Gemini Hakimi Desktop Pet (v2)
 *
 * - 仅挂载 SIDECAR_UI_ENTRYPOINT_AUX_PANE（杜绝 Antigravity 2.37.0 左侧全屏插件路由切回会话时靠左偏移的宿主 bug）
 * - 同时通过本地 Bridge 暴露独立 `/panel/` 供 macOS 菜单栏与右键直接打开原生活动控制中心
 * - 支持透明视频资产（animations/<mood>/*.mov|.webm）热发现与自动降级至 WebGL 柔性骨骼渲染
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildOverlayArgs,
  buildOverlayStdinPayload,
  formatStandaloneBanner,
} from "./overlay-launch.mjs";
import { DATA_DIR, PetStateMachine } from "./state-machine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UI_DIR = path.join(__dirname, "ui");
const PET_WEB_DIR = path.join(__dirname, "pet-web");
const SPRITES_DIR = path.join(__dirname, "sprites");
const ANIMATIONS_DIR = path.join(__dirname, "animations");
const OVERLAY_BIN = path.join(__dirname, "bin", "GeminiPetOverlay");
const BRIDGE_FILE = path.join(DATA_DIR, "bridge.json");
const LATEST_EVENT_FILE = path.join(DATA_DIR, "latest-event.json");

const isStandalone =
  process.argv.includes("--standalone") || !process.env.ANTIGRAVITY_SIDECAR_WEB_PORT;
const noOverlayFlag = process.argv.includes("--no-overlay");

const BRIDGE_TOKEN = crypto.randomBytes(16).toString("hex");
const sseClients = new Set();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
};

const SPRITE_FALLBACKS = {
  "sleep.png": "happy.png",
  "drag.png": "error.png",
  "walk.png": "idle.png",
};

function readFileSafe(filePath) {
  try {
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}

function resolveSpriteBuf(filename) {
  const safeName = path.basename(filename);
  const primary = readFileSafe(path.join(SPRITES_DIR, safeName));
  if (primary) return primary;
  const fallbackName = SPRITE_FALLBACKS[safeName] || "idle.png";
  return readFileSafe(path.join(SPRITES_DIR, fallbackName)) || readFileSafe(path.join(SPRITES_DIR, "idle.png"));
}

// 扫描 animations/<mood>/*.mov|.webm，支持可选 animations/playlist.json 权重配置
function loadPlaylistWeights() {
  try {
    const p = path.join(ANIMATIONS_DIR, "playlist.json");
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
      return parsed && typeof parsed === "object" ? parsed : {};
    }
  } catch {
    // ignore
  }
  return {};
}

function scanVideoManifest() {
  const manifest = {};
  const clipsByMood = {};
  let totalClips = 0;
  const weightsCfg = loadPlaylistWeights();
  try {
    if (!fs.existsSync(ANIMATIONS_DIR)) return { manifest, clipsByMood, totalClips };
    const moods = fs.readdirSync(ANIMATIONS_DIR, { withFileTypes: true });
    for (const dirent of moods) {
      if (!dirent.isDirectory()) continue;
      const mood = dirent.name;
      const moodDir = path.join(ANIMATIONS_DIR, mood);
      const files = fs
        .readdirSync(moodDir)
        .filter((f) => /\.(mov|webm)$/i.test(f) && !f.startsWith("."))
        .sort((a, b) => {
          const am = a.toLowerCase().endsWith(".mov") ? 0 : 1;
          const bm = b.toLowerCase().endsWith(".mov") ? 0 : 1;
          return am - bm || a.localeCompare(b);
        });
      if (files.length > 0) {
        const moodWeights = (weightsCfg[mood] && typeof weightsCfg[mood] === "object") ? weightsCfg[mood] : {};
        const list = files.map((f) => {
          const base = path.basename(f, path.extname(f));
          const entry = moodWeights[f] ?? moodWeights[base];
          const rawW = Number(typeof entry === "object" && entry !== null ? entry.weight : (entry ?? 1));
          const rawS = Number(typeof entry === "object" && entry !== null ? entry.speed : 1);
          const weight = Number.isFinite(rawW) && rawW > 0 ? rawW : 1;
          const speed = Number.isFinite(rawS) && rawS >= 0.5 && rawS <= 1.5 ? rawS : 1;
          return {
            name: base,
            file: f,
            mood,
            weight,
            speed,
            url: `/animations/${encodeURIComponent(mood)}/${encodeURIComponent(f)}`,
          };
        });
        manifest[mood] = list.map((item) => item.url);
        clipsByMood[mood] = list;
        totalClips += list.length;
      }
    }
  } catch {
    // ignore scan errors
  }
  return { manifest, clipsByMood, totalClips };
}

function resolveAllowedClip(url) {
  if (typeof url !== "string" || !url.startsWith("/animations/")) return null;
  const { clipsByMood } = scanVideoManifest();
  for (const clips of Object.values(clipsByMood)) {
    for (const clip of clips) {
      if (clip.url === url) return clip;
    }
  }
  return null;
}

function broadcastSSE(eventName, payload) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

const machine = new PetStateMachine((reason, snapshot) => {
  broadcastSSE("snapshot", { reason, ...snapshot });
});

function consumeFallbackEvent() {
  try {
    if (!fs.existsSync(LATEST_EVENT_FILE)) return;
    const raw = fs.readFileSync(LATEST_EVENT_FILE, "utf8");
    const ev = JSON.parse(raw);
    fs.unlinkSync(LATEST_EVENT_FILE);
    if (ev && ev.ts && Date.now() - ev.ts < 15000) {
      machine.handleHookEvent(ev);
    }
  } catch {
    // ignore
  }
}

// MARK: Local Bridge HTTP + SSE Server (127.0.0.1 ephemeral port)

let bridgePort = 0;

const MAX_JSON_BODY_BYTES = 65536;

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    const contentLength = Number(req.headers["content-length"]);
    if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
      req.pause();
      finish(reject, new HttpError(413, "payload_too_large"));
      return;
    }

    req.on("data", (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8");
      totalBytes += Buffer.byteLength(buf);
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        req.pause();
        finish(reject, new HttpError(413, "payload_too_large"));
        return;
      }
      chunks.push(buf);
    });

    req.on("end", () => {
      if (settled) return;
      const raw = Buffer.concat(chunks, totalBytes).toString("utf8").trim();
      if (!raw) {
        finish(resolve, {});
        return;
      }
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        finish(reject, new HttpError(400, "invalid_json"));
        return;
      }
      if (!isPlainObject(parsed)) {
        finish(reject, new HttpError(400, "invalid_json"));
        return;
      }
      finish(resolve, parsed);
    });

    req.on("error", () => {
      finish(reject, new HttpError(400, "invalid_json"));
    });

    req.on("close", () => {
      finish(reject, new HttpError(400, "request_aborted"));
    });
  });
}

function pipeStaticStream(stream, res) {
  stream.on("error", (err) => {
    console.error("[pet_host] static stream error:", err);
    if (!res.headersSent) {
      res.writeHead(500);
      res.end("Internal Server Error");
    } else if (!res.destroyed) {
      res.destroy();
    }
  });
  stream.pipe(res);
}

function serveStaticFile(req, res, baseDir, relPath) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(relPath);
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }
  if (decodedPath.includes("\0")) {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }
  const safeRel = path.normalize(decodedPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const resolvedBase = path.resolve(baseDir);
  const fullPath = path.resolve(resolvedBase, safeRel);
  if ((fullPath !== resolvedBase && !fullPath.startsWith(resolvedBase + path.sep)) || !fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const st = fs.statSync(fullPath);
  if (!st.isFile()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  // 支持视频 Byte-Range 请求（macOS WKWebView 播放 .mov 必须支持 Range！）
  const range = req.headers.range;
  if (range && (ext === ".mov" || ext === ".webm" || ext === ".mp4")) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (m) {
      const send416 = () => {
        res.writeHead(416, {
          "Content-Range": `bytes */${st.size}`,
          "Accept-Ranges": "bytes",
        });
        res.end();
      };

      if (st.size === 0 || (!m[1] && !m[2])) {
        send416();
        return;
      }

      let start;
      let end;
      if (!m[1]) {
        const suffixLength = Number.parseInt(m[2], 10);
        if (Number.isNaN(suffixLength) || suffixLength <= 0) {
          send416();
          return;
        }
        start = Math.max(0, st.size - suffixLength);
        end = st.size - 1;
      } else {
        start = Number.parseInt(m[1], 10);
        end = m[2] ? Math.min(st.size - 1, Number.parseInt(m[2], 10)) : st.size - 1;
      }

      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= st.size || start > end) {
        send416();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${st.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunkSize,
        "Content-Type": contentType,
      });
      pipeStaticStream(fs.createReadStream(fullPath, { start, end }), res);
      return;
    }
  }

  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": st.size,
    "Accept-Ranges": "bytes",
    "Cache-Control": ext === ".png" || ext === ".mov" || ext === ".webm" ? "public, max-age=3600" : "no-cache",
  });
  pipeStaticStream(fs.createReadStream(fullPath), res);
}

function checkBridgeToken(req, url) {
  const tok =
    req.headers["x-pet-token"] ||
    req.headers["x-sidecar-token"] ||
    url.searchParams.get("token") ||
    "";
  return tok === BRIDGE_TOKEN;
}

function buildPanelSnapshot() {
  const { manifest, clipsByMood, totalClips } = scanVideoManifest();
  return {
    ok: true,
    ...machine.getSnapshot(),
    overlayRunning: Boolean(overlayProc),
    platform: process.platform,
    bridgePort,
    videoClipsCount: totalClips,
    videoMoods: Object.keys(manifest),
    clipsByMood,
  };
}

function isAllowedBridgeRequest(req) {
  const port = bridgePort || bridgeServer.address()?.port || 0;
  if (!port) return false;

  const rawHost = req.headers.host;
  if (typeof rawHost !== "string") return false;
  const host = rawHost.toLowerCase();
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}` && host !== `[::1]:${port}`) {
    return false;
  }

  const rawOrigin = req.headers.origin;
  if (rawOrigin !== undefined) {
    if (typeof rawOrigin !== "string") return false;
    const origin = rawOrigin.toLowerCase();
    if (
      origin !== `http://127.0.0.1:${port}` &&
      origin !== `http://localhost:${port}` &&
      origin !== `http://[::1]:${port}`
    ) {
      return false;
    }
  }

  return true;
}

const bridgeServer = http.createServer(async (req, res) => {
  try {
    if (!isAllowedBridgeRequest(req)) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "forbidden" }));
      return;
    }

    let url;
    try {
      url = new URL(req.url || "/", "http://127.0.0.1");
    } catch {
      res.writeHead(400);
      res.end("Bad Request");
      return;
    }

    // Pet overlay static assets
    if (req.method === "GET" && (url.pathname === "/pet" || url.pathname === "/pet/")) {
      serveStaticFile(req, res, PET_WEB_DIR, "index.html");
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/pet/")) {
      serveStaticFile(req, res, PET_WEB_DIR, url.pathname.slice("/pet/".length));
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/sprites/")) {
      const buf = resolveSpriteBuf(url.pathname.slice("/sprites/".length));
      if (!buf) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" });
      res.end(buf);
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/animations/")) {
      serveStaticFile(req, res, ANIMATIONS_DIR, url.pathname.slice("/animations/".length));
      return;
    }

    // Native Control Center Window routes (loopback only)
    if (req.method === "GET" && (url.pathname === "/panel" || url.pathname === "/panel/")) {
      serveStaticFile(req, res, UI_DIR, "index.html");
      return;
    }
    if (req.method === "GET" && (url.pathname === "/styles.css" || url.pathname === "/app.js")) {
      serveStaticFile(req, res, UI_DIR, url.pathname.slice(1));
      return;
    }
    if (req.method === "GET" && url.pathname === "/preload.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
      res.end("/* native control window noop preload */");
      return;
    }

    // Authenticated APIs
    if (!checkBridgeToken(req, url)) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }

    if (req.method === "GET" && (url.pathname === "/api/snapshot" || url.pathname === "/api/status")) {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(buildPanelSnapshot()));
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/media-manifest") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(scanVideoManifest()));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/rescan-media") {
      const media = scanVideoManifest();
      broadcastSSE("media", media);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, ...media }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/play-clip") {
      const data = await readJsonBody(req);
      const clip = resolveAllowedClip(data?.url);
      if (!clip) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "invalid_clip_url" }));
        return;
      }
      broadcastSSE("play-clip", { mood: clip.mood, url: clip.url, name: clip.name, speed: clip.speed });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/stream") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write(`event: snapshot\ndata: ${JSON.stringify({ reason: "init", ...machine.getSnapshot() })}\n\n`);
      sseClients.add(res);
      const keepalive = setInterval(() => {
        try {
          res.write(": ping\n\n");
        } catch {
          clearInterval(keepalive);
          sseClients.delete(res);
        }
      }, 20000);
      req.on("close", () => {
        clearInterval(keepalive);
        sseClients.delete(res);
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/hook-event") {
      const payload = await readJsonBody(req);
      machine.handleHookEvent(payload);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/settings") {
      const patch = await readJsonBody(req);
      const settings = machine.updateSettings(patch);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, settings, state: machine.state, overlayRunning: Boolean(overlayProc) }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/interact") {
      const rawData = await readJsonBody(req);
      const data = isPlainObject(rawData) ? rawData : {};
      machine.handleInteraction(data.action, data);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, state: machine.state, settings: machine.settings }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/reset-position") {
      const settings = machine.updateSettings({ position: null });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, settings, state: machine.state }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/restart-overlay") {
      stopOverlay();
      setTimeout(() => launchOverlay(), 200);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  } catch (err) {
    if (err instanceof HttpError) {
      if (!res.headersSent) {
        const headers = { "Content-Type": "application/json" };
        if (err.status === 413) {
          headers.Connection = "close";
        }
        res.writeHead(err.status, headers);
        res.end(JSON.stringify({ error: err.code }), () => {
          if (err.status === 413) {
            req.destroy();
          }
        });
      }
      return;
    }
    console.error("[pet_host] bridge request error:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "internal_error" }));
    } else if (!res.writableEnded) {
      res.end();
    }
  }
});

function writeBridgeFile(port) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(DATA_DIR, 0o700);
    } catch {
      // ignore chmod failure on non-POSIX or restricted filesystems
    }
    const tmp = `${BRIDGE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(
      tmp,
      JSON.stringify({
        pid: process.pid,
        port,
        token: BRIDGE_TOKEN,
        startedAt: Date.now(),
      }),
      { mode: 0o600 }
    );
    fs.renameSync(tmp, BRIDGE_FILE);
  } catch (err) {
    console.error("[pet_host] failed writing bridge.json:", err);
  }
}

function cleanupBridgeFile() {
  try {
    if (fs.existsSync(BRIDGE_FILE)) {
      const data = JSON.parse(fs.readFileSync(BRIDGE_FILE, "utf8"));
      if (data.pid === process.pid) fs.unlinkSync(BRIDGE_FILE);
    }
  } catch {
    // ignore
  }
}

// MARK: Supervised macOS Swift Floating Overlay Process

let overlayProc = null;
let shuttingDown = false;
let respawnTimer = null;

function launchOverlay() {
  if (shuttingDown || noOverlayFlag || process.platform !== "darwin") return;
  if (!fs.existsSync(OVERLAY_BIN)) {
    console.error("[pet_host] GeminiPetOverlay binary not found at", OVERLAY_BIN);
    return;
  }
  if (overlayProc) return;

  const args = buildOverlayArgs({
    bridgePort,
    parentPid: process.pid,
    isStandalone,
    bridgeFile: BRIDGE_FILE,
  });

  const child = spawn(OVERLAY_BIN, args, { stdio: ["pipe", "pipe", "pipe"] });
  overlayProc = child;

  if (child.stdin) {
    child.stdin.on("error", () => {
      // ignore EPIPE if overlay exits before reading stdin
    });
    child.stdin.end(buildOverlayStdinPayload(BRIDGE_TOKEN));
  }

  child.stderr?.on("data", (d) => {
    const line = String(d).trim();
    if (line) console.error("[overlay]", line);
  });

  child.on("exit", (code, sig) => {
    if (overlayProc === child) overlayProc = null;
    if (!shuttingDown) {
      console.error(`[pet_host] overlay exited (code=${code}, sig=${sig}), respawning in 1.5s`);
      clearTimeout(respawnTimer);
      respawnTimer = setTimeout(() => launchOverlay(), 1500);
      if (typeof respawnTimer.unref === "function") respawnTimer.unref();
    }
  });
}

function stopOverlay() {
  clearTimeout(respawnTimer);
  if (overlayProc) {
    try {
      overlayProc.kill("SIGTERM");
    } catch {
      // ignore
    }
    overlayProc = null;
  }
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopOverlay();
  machine.destroy();
  cleanupBridgeFile();
  for (const res of sseClients) {
    try {
      res.end();
    } catch {
      // ignore
    }
  }
  sseClients.clear();
  try {
    bridgeServer.close();
  } catch {
    // ignore
  }
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
process.on("SIGHUP", shutdown);
process.on("exit", () => {
  stopOverlay();
  cleanupBridgeFile();
});

await new Promise((resolve) => {
  bridgeServer.listen(0, "127.0.0.1", () => {
    bridgePort = bridgeServer.address().port;
    writeBridgeFile(bridgePort);
    consumeFallbackEvent();
    console.log(`[pet_host] bridge listening on http://127.0.0.1:${bridgePort}`);
    resolve();
  });
});

launchOverlay();

// Auto-retire on disk update so Antigravity respawns fresh code cleanly
if (!isStandalone) {
  const watchedFiles = ["main.mjs", "overlay-launch.mjs", "state-machine.mjs", "pet-web/pet.js", "bin/GeminiPetOverlay"].map((f) => path.join(__dirname, f));
  const readSig = () =>
    watchedFiles
      .map((p) => {
        try {
          const st = fs.statSync(p);
          return `${Math.floor(st.mtimeMs)}:${st.size}`;
        } catch {
          return "missing";
        }
      })
      .join("|");
  const bootSig = readSig();
  const watchTimer = setInterval(() => {
    const cur = readSig();
    if (cur !== bootSig && !cur.includes("missing")) {
      shutdown();
    }
  }, 3000);
  if (typeof watchTimer.unref === "function") watchTimer.unref();
}

// MARK: Antigravity Native Sidecar Control Panel (AUX_PANE only — zero sidebar route layout glitch!)

function renderControlPanelHtml() {
  return readFileSafe(path.join(UI_DIR, "index.html"))?.toString("utf8") || "<h1>Missing UI</h1>";
}

if (!isStandalone) {
  const { SidecarApp, Response } = await import("sidecar_sdk");
  const app = new SidecarApp();

  app.page("/", () => renderControlPanelHtml());
  app.page("/pane", () => renderControlPanelHtml());

  app.api("/styles.css", () => new Response(readFileSafe(path.join(UI_DIR, "styles.css")) || "", { contentType: "text/css; charset=utf-8" }), "GET");
  app.api("/app.js", () => new Response(readFileSafe(path.join(UI_DIR, "app.js")) || "", { contentType: "application/javascript; charset=utf-8" }), "GET");

  for (const name of ["idle", "thinking", "working", "reading", "alert", "error", "sleep", "happy", "drag"]) {
    app.api(
      `/sprites/${name}.png`,
      () => new Response(resolveSpriteBuf(`${name}.png`) || Buffer.alloc(0), { contentType: "image/png" }),
      "GET"
    );
  }

  app.api("/api/status", () => buildPanelSnapshot(), "GET");
  app.api(
    "/api/settings",
    (data) => {
      const settings = machine.updateSettings(data || {});
      return { ok: true, settings, state: machine.state, overlayRunning: Boolean(overlayProc) };
    },
    "POST"
  );
  app.api(
    "/api/interact",
    (data) => {
      machine.handleInteraction(data?.action, data || {});
      return { ok: true, state: machine.state, settings: machine.settings };
    },
    "POST"
  );
  app.api(
    "/api/reset-position",
    () => {
      const settings = machine.updateSettings({ position: null });
      return { ok: true, settings, state: machine.state };
    },
    "POST"
  );
  app.api(
    "/api/restart-overlay",
    () => {
      stopOverlay();
      setTimeout(() => launchOverlay(), 200);
      return { ok: true };
    },
    "POST"
  );
  app.api(
    "/api/rescan-media",
    () => {
      const media = scanVideoManifest();
      broadcastSSE("media", media);
      return { ok: true, ...media };
    },
    "POST"
  );
  app.api(
    "/api/play-clip",
    (data) => {
      const clip = resolveAllowedClip(data?.url);
      if (!clip) {
        return { ok: false, error: "invalid_clip_url" };
      }
      broadcastSSE("play-clip", { mood: clip.mood, url: clip.url, name: clip.name, speed: clip.speed });
      return { ok: true };
    },
    "POST"
  );

  await app.run();
} else {
  console.log(formatStandaloneBanner(bridgePort, BRIDGE_FILE));
}
