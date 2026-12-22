#!/usr/bin/env node
/**
 * Gemini 哈基米桌宠 CLI 工具：build / install / status / uninstall
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const PLUGIN_SRC = path.join(ROOT_DIR, "plugin");
const PLUGINS_DIR = path.join(os.homedir(), ".gemini", "config", "plugins");
const PLUGIN_DEST = path.join(PLUGINS_DIR, "gemini-pet");
const DATA_DIR = path.join(os.homedir(), ".gemini", "antigravity", "gemini-pet");
const BUILD_SH = path.join(ROOT_DIR, "native", "macos", "build.sh");
const OVERLAY_BIN = path.join(PLUGIN_SRC, "sidecars", "pet_host", "bin", "GeminiPetOverlay");

const cmd = process.argv[2] || "install";

function buildNative() {
  if (process.platform !== "darwin") {
    console.log("[install] Non-macOS platform detected; skipping Swift overlay build.");
    return;
  }
  console.log("[install] Building macOS native Swift overlay...");
  execFileSync("/bin/bash", [BUILD_SH], { stdio: "inherit" });
}

function installPlugin() {
  buildNative();
  fs.mkdirSync(PLUGINS_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(DATA_DIR, 0o700);
  } catch {
    // ignore chmod failure on non-POSIX or restricted filesystems
  }

  // Remove old symlink or directory safely
  try {
    const lstat = fs.lstatSync(PLUGIN_DEST);
    if (lstat.isSymbolicLink()) {
      fs.unlinkSync(PLUGIN_DEST);
    } else if (lstat.isDirectory()) {
      fs.rmSync(PLUGIN_DEST, { recursive: true, force: true });
    }
  } catch {
    // not installed yet
  }

  // Symlink directly to workspace plugin/ so local updates take effect immediately
  fs.symlinkSync(PLUGIN_SRC, PLUGIN_DEST, "dir");
  console.log(`[install] Installed plugin symlink: ${PLUGIN_DEST} -> ${PLUGIN_SRC}`);
  console.log("[install] Antigravity will automatically discover & launch the Sidecar (or toggle it on Customizations page).");
}

function uninstallPlugin() {
  try {
    const lstat = fs.lstatSync(PLUGIN_DEST);
    if (lstat.isSymbolicLink()) {
      fs.unlinkSync(PLUGIN_DEST);
    } else {
      fs.rmSync(PLUGIN_DEST, { recursive: true, force: true });
    }
    console.log(`[uninstall] Removed ${PLUGIN_DEST}`);
  } catch {
    console.log("[uninstall] Plugin is not installed.");
  }
}

function redactBridgeInfo(bridge) {
  if (!bridge || typeof bridge !== "object") return bridge;
  const redacted = { ...bridge };
  if (Object.prototype.hasOwnProperty.call(redacted, "token")) {
    redacted.token = redacted.token ? "[REDACTED]" : "";
  }
  return redacted;
}

function showStatus() {
  const installed = fs.existsSync(PLUGIN_DEST);
  const binExists = fs.existsSync(OVERLAY_BIN);
  const bridgeFile = path.join(DATA_DIR, "bridge.json");
  let bridge = null;
  if (fs.existsSync(bridgeFile)) {
    try {
      bridge = redactBridgeInfo(JSON.parse(fs.readFileSync(bridgeFile, "utf8")));
    } catch {
      bridge = null;
    }
  }
  const settingsFile = path.join(DATA_DIR, "settings.json");
  let settings = null;
  if (fs.existsSync(settingsFile)) {
    try {
      settings = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    } catch {
      settings = null;
    }
  }
  console.log(
    JSON.stringify(
      {
        installed,
        pluginDest: PLUGIN_DEST,
        pluginSrc: PLUGIN_SRC,
        overlayBinaryBuilt: binExists,
        bridge,
        settings,
      },
      null,
      2
    )
  );
}

if (cmd === "build") {
  buildNative();
} else if (cmd === "install") {
  installPlugin();
} else if (cmd === "uninstall") {
  uninstallPlugin();
} else if (cmd === "status") {
  showStatus();
} else {
  console.error("Usage: node scripts/install.mjs [build|install|status|uninstall]");
  process.exit(1);
}
