import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const MAIN_SCRIPT = path.join(REPO_ROOT, "plugin", "sidecars", "pet_host", "main.mjs");
const HOOK_EMIT_SCRIPT = path.join(REPO_ROOT, "plugin", "scripts", "hook-emit.mjs");

function waitForBridgeFile(bridgeFile, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const check = () => {
      if (fs.existsSync(bridgeFile)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(bridgeFile, "utf8"));
          if (parsed && parsed.port && parsed.token) {
            resolve(parsed);
            return;
          }
        } catch {
          // retry until atomic rename settles
        }
      }
      if (Date.now() > deadline) {
        reject(new Error(`Timed out waiting for ${bridgeFile}`));
        return;
      }
      setTimeout(check, 50);
    };
    check();
  });
}

function sendHttpRequest({ port, method = "GET", reqPath = "/", headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: reqPath,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );
    req.on("error", reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

function sendRawHttp10NoHost(port, reqPath) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port }, () => {
      socket.write(`GET ${reqPath} HTTP/1.0\r\nConnection: close\r\n\r\n`);
    });
    let raw = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      raw += chunk;
    });
    socket.on("end", () => {
      const statusLine = raw.split("\r\n")[0] || "";
      const match = /^HTTP\/1\.[01] (\d{3})/.exec(statusLine);
      resolve({ statusCode: match ? Number(match[1]) : 0, raw });
    });
    socket.on("error", reject);
  });
}

describe("bridgeServer Host and Origin validation", () => {
  let tempHome;
  let dataDir;
  let bridgeFile;
  let serverProc;
  let bridge;

  before(async () => {
    tempHome = fs.mkdtempSync(path.join(os.tmpdir(), "gemini-pet-bridge-test-"));
    dataDir = path.join(tempHome, ".gemini", "antigravity", "gemini-pet");
    bridgeFile = path.join(dataDir, "bridge.json");

    serverProc = spawn(process.execPath, [MAIN_SCRIPT, "--standalone", "--no-overlay"], {
      env: { ...process.env, HOME: tempHome },
      stdio: ["ignore", "pipe", "pipe"],
    });

    bridge = await waitForBridgeFile(bridgeFile);
  });

  after(async () => {
    if (serverProc && serverProc.exitCode === null) {
      await new Promise((resolve) => {
        serverProc.once("exit", resolve);
        serverProc.kill("SIGTERM");
        setTimeout(() => {
          if (serverProc.exitCode === null) serverProc.kill("SIGKILL");
          resolve();
        }, 3000);
      });
    }
    if (tempHome && fs.existsSync(tempHome)) {
      fs.rmSync(tempHome, { recursive: true, force: true });
    }
  });

  it("allows valid loopback Host with no Origin on static routes", async () => {
    const petRes = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: { Host: `127.0.0.1:${bridge.port}` },
    });
    assert.equal(petRes.statusCode, 200);
    assert.equal(petRes.headers["access-control-allow-origin"], undefined);

    const panelRes = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/panel/",
      headers: { Host: `127.0.0.1:${bridge.port}` },
    });
    assert.equal(panelRes.statusCode, 200);

    const localhostRes = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: { Host: `localhost:${bridge.port}` },
    });
    assert.equal(localhostRes.statusCode, 200);

    const upperCaseHostRes = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: { Host: `LOCALHOST:${bridge.port}` },
    });
    assert.equal(upperCaseHostRes.statusCode, 200);

    const ipv6HostRes = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: { Host: `[::1]:${bridge.port}` },
    });
    assert.equal(ipv6HostRes.statusCode, 200);
  });

  it("allows valid loopback Host with matching loopback Origin", async () => {
    const resIp = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: {
        Host: `127.0.0.1:${bridge.port}`,
        Origin: `http://127.0.0.1:${bridge.port}`,
      },
    });
    assert.equal(resIp.statusCode, 200);

    const resLocalhost = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/panel/",
      headers: {
        Host: `localhost:${bridge.port}`,
        Origin: `http://localhost:${bridge.port}`,
      },
    });
    assert.equal(resLocalhost.statusCode, 200);
  });

  it("rejects non-loopback Host headers with HTTP 403 on all routes", async () => {
    const petRebind = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: {
        Host: `rebind.example:${bridge.port}`,
        Origin: `http://rebind.example:${bridge.port}`,
      },
    });
    assert.equal(petRebind.statusCode, 403);
    assert.equal(petRebind.headers["access-control-allow-origin"], undefined);

    const panelRebind = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/panel/",
      headers: {
        Host: `rebind.example:${bridge.port}`,
        Origin: `http://rebind.example:${bridge.port}`,
      },
    });
    assert.equal(panelRebind.statusCode, 403);

    const hostOnlyRebind = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: { Host: `rebind.example:${bridge.port}` },
    });
    assert.equal(hostOnlyRebind.statusCode, 403);

    const wrongPortHost = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: { Host: `127.0.0.1:1` },
    });
    assert.equal(wrongPortHost.statusCode, 403);

    const apiRebindEvenWithToken = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/api/snapshot",
      headers: {
        Host: `rebind.example:${bridge.port}`,
        "X-Pet-Token": bridge.token,
      },
    });
    assert.equal(apiRebindEvenWithToken.statusCode, 403);

    const noHostRes = await sendRawHttp10NoHost(bridge.port, "/pet/index.html");
    assert.equal(noHostRes.statusCode, 403);
  });

  it("rejects untrusted Origin headers with HTTP 403 even with valid Host", async () => {
    const evilOrigin = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: {
        Host: `127.0.0.1:${bridge.port}`,
        Origin: "https://evil.example",
      },
    });
    assert.equal(evilOrigin.statusCode, 403);
    assert.equal(evilOrigin.headers["access-control-allow-origin"], undefined);

    const nullOrigin = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/panel/",
      headers: {
        Host: `127.0.0.1:${bridge.port}`,
        Origin: "null",
      },
    });
    assert.equal(nullOrigin.statusCode, 403);

    const emptyOrigin = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/pet/index.html",
      headers: {
        Host: `127.0.0.1:${bridge.port}`,
        Origin: "",
      },
    });
    assert.equal(emptyOrigin.statusCode, 403);

    const suffixSpoofOrigin = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/api/snapshot",
      headers: {
        Host: `127.0.0.1:${bridge.port}`,
        Origin: `http://127.0.0.1:${bridge.port}.evil.example`,
        "X-Pet-Token": bridge.token,
      },
    });
    assert.equal(suffixSpoofOrigin.statusCode, 403);
  });

  it("preserves checkBridgeToken enforcement and allows hook-emit.mjs requests", async () => {
    const unauthApi = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/api/snapshot",
      headers: { Host: `127.0.0.1:${bridge.port}` },
    });
    assert.equal(unauthApi.statusCode, 401);

    const authApi = await sendHttpRequest({
      port: bridge.port,
      reqPath: "/api/snapshot",
      headers: {
        Host: `127.0.0.1:${bridge.port}`,
        "X-Pet-Token": bridge.token,
      },
    });
    assert.equal(authApi.statusCode, 200);

    const directHookRes = await sendHttpRequest({
      port: bridge.port,
      method: "POST",
      reqPath: "/api/hook-event",
      headers: {
        Host: `127.0.0.1:${bridge.port}`,
        "Content-Type": "application/json",
        "X-Pet-Token": bridge.token,
      },
      body: JSON.stringify({ event: "PreInvocation", ts: Date.now() }),
    });
    assert.equal(directHookRes.statusCode, 200);

    // Also run the actual hook-emit.mjs script end-to-end
    const stdout = await new Promise((resolve, reject) => {
      const child = execFile(
        process.execPath,
        [HOOK_EMIT_SCRIPT, "PreInvocation"],
        { env: { ...process.env, HOME: tempHome } },
        (err, out) => {
          if (err) reject(err);
          else resolve(out);
        }
      );
      child.stdin.end(JSON.stringify({ hookEventName: "PreInvocation" }));
    });
    assert.equal(stdout.trim(), "{}");
    assert.equal(fs.existsSync(path.join(dataDir, "latest-event.json")), false);
  });
});
