import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildOverlayArgs,
  buildOverlayStdinPayload,
  formatStandaloneBanner,
} from "../plugin/sidecars/pet_host/overlay-launch.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

test("buildOverlayArgs omits BRIDGE_TOKEN and --token from CLI arguments", () => {
  const secretToken = "deadbeef0123456789abcdef01234567";
  const bridgeFile = "/tmp/fake-home/.gemini/antigravity/gemini-pet/bridge.json";

  const sidecarArgs = buildOverlayArgs({
    bridgePort: 45123,
    parentPid: 9876,
    isStandalone: false,
    bridgeFile,
  });

  assert.ok(!sidecarArgs.includes("--token"), "args must not include --token");
  assert.ok(
    !sidecarArgs.some((arg) => arg.includes("token=") || arg.includes(secretToken)),
    "args must not embed token in any flag or URL"
  );
  assert.deepEqual(sidecarArgs, [
    "--bridge",
    "http://127.0.0.1:45123",
    "--parent-pid",
    "9876",
    "--bridge-file",
    bridgeFile,
    "--watch-antigravity",
  ]);

  const standaloneArgs = buildOverlayArgs({
    bridgePort: 45123,
    parentPid: 9876,
    isStandalone: true,
    bridgeFile,
  });
  assert.ok(!standaloneArgs.includes("--watch-antigravity"));
  assert.ok(!standaloneArgs.includes("--token"));
});

test("buildOverlayStdinPayload serializes token as JSON line", () => {
  const secretToken = "cafebabe0123456789abcdef01234567";
  const raw = buildOverlayStdinPayload(secretToken);
  assert.ok(raw.endsWith("\n"));
  assert.deepEqual(JSON.parse(raw), { token: secretToken });
});

test("formatStandaloneBanner does not include token query parameter", () => {
  const banner = formatStandaloneBanner(51234, "/tmp/bridge.json");
  assert.ok(banner.includes("http://127.0.0.1:51234/panel/"));
  assert.ok(banner.includes("/tmp/bridge.json"));
  assert.ok(!banner.includes("?token="));
});

test("standalone pet_host enforces 0700/0600 permissions and does not leak token to stdout", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "gemini-pet-test-"));
  const dataDir = path.join(tmpHome, ".gemini", "antigravity", "gemini-pet");
  const bridgeFile = path.join(dataDir, "bridge.json");

  // Pre-create DATA_DIR with overly permissive mode to verify chmod hardening
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o755 });
  fs.chmodSync(dataDir, 0o755);

  const hostProc = spawn(
    process.execPath,
    [path.join(ROOT_DIR, "plugin/sidecars/pet_host/main.mjs"), "--standalone", "--no-overlay"],
    {
      env: { ...process.env, HOME: tmpHome },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let stdout = "";
  let stderr = "";
  hostProc.stdout.on("data", (chunk) => {
    stdout += String(chunk);
  });
  hostProc.stderr.on("data", (chunk) => {
    stderr += String(chunk);
  });

  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`pet_host did not start in time. stdout=${stdout} stderr=${stderr}`));
      }, 5000);

      const checkReady = () => {
        if (stdout.includes("[pet_host standalone]") && fs.existsSync(bridgeFile)) {
          clearTimeout(timeout);
          resolve();
        }
      };

      hostProc.stdout.on("data", checkReady);
      hostProc.on("exit", (code) => {
        clearTimeout(timeout);
        reject(new Error(`pet_host exited early with code ${code}. stderr=${stderr}`));
      });
    });

    // Verify DATA_DIR is 0o700 and bridge.json is 0o600
    assert.equal(fs.statSync(dataDir).mode & 0o777, 0o700, "DATA_DIR must be tightened to 0o700");
    assert.equal(fs.statSync(bridgeFile).mode & 0o777, 0o600, "bridge.json must be mode 0o600");

    const bridge = JSON.parse(fs.readFileSync(bridgeFile, "utf8"));
    assert.match(bridge.token, /^[0-9a-f]{32}$/);
    assert.ok(bridge.port > 0);

    // Standalone stdout must not leak the token
    assert.ok(!stdout.includes(bridge.token), "pet_host standalone stdout must not contain BRIDGE_TOKEN");
    assert.ok(!stdout.includes("?token="), "pet_host standalone stdout must not contain ?token=");

    // Bridge auth still enforces token
    const unauthRes = await fetch(`http://127.0.0.1:${bridge.port}/api/status`);
    assert.equal(unauthRes.status, 401);

    const authRes = await fetch(`http://127.0.0.1:${bridge.port}/api/status`, {
      headers: { "X-Pet-Token": bridge.token },
    });
    assert.equal(authRes.status, 200);
    const snap = await authRes.json();
    assert.equal(snap.ok, true);

    // scripts/install.mjs status must redact bridge.token
    const statusOut = execFileSync(
      process.execPath,
      [path.join(ROOT_DIR, "scripts/install.mjs"), "status"],
      {
        env: { ...process.env, HOME: tmpHome },
        encoding: "utf8",
      }
    );
    assert.ok(!statusOut.includes(bridge.token), "install.mjs status stdout must not contain BRIDGE_TOKEN");
    const statusJson = JSON.parse(statusOut);
    assert.equal(statusJson.bridge.port, bridge.port);
    assert.equal(statusJson.bridge.token, "[REDACTED]");
  } finally {
    hostProc.kill("SIGTERM");
    await new Promise((resolve) => hostProc.once("exit", resolve));
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("GeminiPetOverlay.swift removes --token flag and validates bridge.json privately", () => {
  const swiftSrc = fs.readFileSync(
    path.join(ROOT_DIR, "native/macos/GeminiPetOverlay.swift"),
    "utf8"
  );
  assert.ok(!swiftSrc.includes('case "--token"'), "Swift overlay must not accept --token CLI flag");
  assert.ok(swiftSrc.includes("readTokenFromStdin"), "Swift overlay should read token from stdin pipe");
  assert.ok(swiftSrc.includes("readBridgeFile"), "Swift overlay should fall back to reading bridge.json");
  assert.ok(swiftSrc.includes("O_NOFOLLOW"), "Swift overlay should reject symlinked bridge.json");
  assert.ok(swiftSrc.includes("S_IFREG"), "Swift overlay should verify bridge.json is a regular file");
  assert.ok(swiftSrc.includes("getuid()"), "Swift overlay should verify bridge.json UID ownership");
});
