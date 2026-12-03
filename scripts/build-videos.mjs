#!/usr/bin/env node
/**
 * 批量将 raw_videos/<mood>/*.mp4 (绿幕或白底 AI 生成视频) 自动转码为 macOS 透明 HEVC-Alpha .mov
 * 并输出至 plugin/sidecars/pet_host/animations/<mood>/
 *
 * 用法：
 *   node scripts/build-videos.mjs           # 默认绿幕抠像 (#00FF00)
 *   node scripts/build-videos.mjs --white   # 白底视频抠像 (#FFFFFF)
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RAW_DIR = path.join(ROOT, "raw_videos");
const OUT_DIR = path.join(ROOT, "plugin", "sidecars", "pet_host", "animations");
const SWIFT_SRC = path.join(__dirname, "video2alpha.swift");
const BIN = path.join(__dirname, "video2alpha");

const keyMode = process.argv.includes("--white") ? "white" : "green";
const forceRebuild = process.argv.includes("--force");

if (!fs.existsSync(BIN) || fs.statSync(SWIFT_SRC).mtimeMs > fs.statSync(BIN).mtimeMs) {
  console.log("[build-videos] Compiling native video2alpha (Apple VideoToolbox HEVC-Alpha)...");
  execFileSync(
    "swiftc",
    ["-O", SWIFT_SRC, "-o", BIN, "-framework", "AVFoundation", "-framework", "CoreImage", "-framework", "CoreGraphics", "-framework", "VideoToolbox"],
    { stdio: "inherit" }
  );
}

const MOODS = ["idle", "walk", "thinking", "working", "reading", "alert", "error", "sleep", "happy", "drag"];
for (const m of MOODS) {
  fs.mkdirSync(path.join(RAW_DIR, m), { recursive: true });
}

let converted = 0;
for (const mood of MOODS) {
  const dir = path.join(RAW_DIR, mood);
  const files = fs.readdirSync(dir).filter((f) => /\.(mp4|mov|webm)$/i.test(f) && !f.startsWith("."));
  if (files.length === 0) continue;
  const targetDir = path.join(OUT_DIR, mood);
  fs.mkdirSync(targetDir, { recursive: true });

  for (const file of files) {
    const base = path.basename(file, path.extname(file));
    const src = path.join(dir, file);
    const dst = path.join(targetDir, `${base}.mov`);
    if (!forceRebuild && fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) {
      continue;
    }
    execFileSync(BIN, [src, dst, "512", keyMode], { stdio: "inherit" });
    converted++;
  }
}

if (converted === 0) {
  console.log(`[build-videos] 未在 raw_videos/<状态>/ 找到源视频。`);
  console.log(`请参考 prompts/GoogleFlow提示词.md 生成绿幕视频，放入 raw_videos/idle/、raw_videos/walk/ 等目录后再运行本脚本。`);
} else {
  console.log(`[build-videos] 完成！共转换 ${converted} 段透明 .mov 动画至 ${OUT_DIR}`);
  // 通知运行中的桌宠热刷新动作库（零重启即时生效！）
  try {
    const os = await import("node:os");
    const bridgePath = path.join(os.default.homedir(), ".gemini", "antigravity", "gemini-pet", "bridge.json");
    if (fs.existsSync(bridgePath)) {
      const b = JSON.parse(fs.readFileSync(bridgePath, "utf8"));
      const r = await fetch(`http://127.0.0.1:${b.port}/api/rescan-media`, {
        method: "POST",
        headers: { "X-Pet-Token": b.token || "" },
      });
      if (r.ok) {
        console.log("[build-videos] 已自动热通知桌宠加载最新透明视频，无需重启！");
      }
    }
  } catch {
    // 桌宠未运行时静默忽略
  }
}
