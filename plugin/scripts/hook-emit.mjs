#!/usr/bin/env node
/**
 * 极轻量 Antigravity 生命周期 Hook 上报脚本（目标耗时 <20ms，永不阻塞主对话）
 * 从 stdin 读取 Antigravity Hook JSON，上报到本机 pet_host Sidecar 并立即返回合规响应。
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const eventArg = process.argv[2] || "";
const DATA_DIR = path.join(os.homedir(), ".gemini", "antigravity", "gemini-pet");
const BRIDGE_FILE = path.join(DATA_DIR, "bridge.json");
const LATEST_EVENT_FILE = path.join(DATA_DIR, "latest-event.json");

function finish(eventName) {
  // 严格遵循 hooks.md 契约：
  // - Stop 返回非 "continue" 的 decision 允许正常结束
  // - 其他事件（SessionStart / PreInvocation / PostToolUse / PostInvocation）返回 {}
  if (eventName === "Stop") {
    process.stdout.write('{"decision":"stop"}\n');
  } else {
    process.stdout.write("{}\n");
  }
  process.exit(0);
}

function readStdinSafe(timeoutMs = 80) {
  return new Promise((resolve) => {
    let raw = "";
    let done = false;
    const finishRead = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(raw);
    };
    const timer = setTimeout(finishRead, timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 65536) finishRead();
    });
    process.stdin.on("end", finishRead);
    process.stdin.on("error", finishRead);
    process.stdin.resume();
  });
}

function postToBridge(bridge, payload, timeoutMs = 120) {
  return new Promise((resolve) => {
    const body = JSON.stringify(payload);
    const req = http.request(
      {
        host: "127.0.0.1",
        port: bridge.port,
        path: "/api/hook-event",
        method: "POST",
        timeout: timeoutMs,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          "X-Pet-Token": bridge.token || "",
        },
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve(true));
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
    req.write(body);
    req.end();
  });
}

async function main() {
  const raw = await readStdinSafe(80);
  let input = {};
  if (raw.trim()) {
    try {
      input = JSON.parse(raw);
    } catch {
      input = {};
    }
  }

  const eventName = input.hookEventName || eventArg || "Unknown";
  const payload = {
    event: eventName,
    ts: Date.now(),
    conversationId: input.conversationId || "",
    modelName: input.modelName || "",
    toolName: input.toolCall?.name || "",
    toolError: input.error || "",
    terminationReason: input.terminationReason || "",
    fullyIdle: typeof input.fullyIdle === "boolean" ? input.fullyIdle : undefined,
    invocationNum: input.invocationNum,
    stepIdx: input.stepIdx,
  };

  // 先尝试快速直连本机 Sidecar Bridge（通常 1~3ms 完成）
  let delivered = false;
  try {
    if (fs.existsSync(BRIDGE_FILE)) {
      const bridge = JSON.parse(fs.readFileSync(BRIDGE_FILE, "utf8"));
      if (bridge && bridge.port) {
        delivered = await postToBridge(bridge, payload, 120);
      }
    }
  } catch {
    // 静默忽略，绝不影响反重力主流程
  }

  // 兜底写入本地最新事件快照，便于 Sidecar 刚启动时立即同步
  if (!delivered) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
      try {
        fs.chmodSync(DATA_DIR, 0o700);
      } catch {
        // 忽略非 POSIX 或受限文件系统上的 chmod 错误
      }
      const tmp = `${LATEST_EVENT_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload), { encoding: "utf8", mode: 0o600 });
      fs.renameSync(tmp, LATEST_EVENT_FILE);
    } catch {
      // 忽略磁盘错误
    }
  }

  finish(eventName);
}

main().catch(() => finish(eventArg));
