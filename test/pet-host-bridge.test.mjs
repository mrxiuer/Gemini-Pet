import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { PetStateMachine } from "../plugin/sidecars/pet_host/state-machine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAIN_MJS = path.resolve(__dirname, "../plugin/sidecars/pet_host/main.mjs");

function httpRequest({ port, method = "GET", reqPath = "/", headers = {}, body = null, chunked = false }) {
  return new Promise((resolve, reject) => {
    const reqHeaders = { ...headers };
    if (body !== null && !chunked && !("Content-Length" in reqHeaders)) {
      reqHeaders["Content-Length"] = Buffer.byteLength(body);
    }
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: reqPath,
        method,
        headers: reqHeaders,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          const text = buf.toString("utf8");
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            // not JSON
          }
          resolve({ status: res.statusCode, headers: res.headers, buf, text, json });
        });
      }
    );

    req.on("error", reject);

    if (body !== null) {
      if (chunked) {
        req.setHeader("Transfer-Encoding", "chunked");
        const buf = Buffer.isBuffer(body) ? body : Buffer.from(body, "utf8");
        const step = 16384;
        for (let offset = 0; offset < buf.length; offset += step) {
          req.write(buf.subarray(offset, offset + step));
        }
        req.end();
      } else {
        req.end(body);
      }
    } else {
      req.end();
    }
  });
}

function sendRawGet(port, rawTarget) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port }, () => {
      socket.write(`GET ${rawTarget} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`);
    });
    let raw = "";
    socket.setEncoding("utf8");
    socket.on("data", (c) => {
      raw += c;
    });
    socket.on("end", () => {
      const statusLine = raw.split("\r\n")[0] || "";
      const match = /^HTTP\/1\.[01] (\d{3})/.exec(statusLine);
      resolve({ status: match ? Number(match[1]) : 0, raw });
    });
    socket.on("error", reject);
  });
}

async function waitForBridgeFile(bridgeFile, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(bridgeFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(bridgeFile, "utf8"));
        if (parsed && parsed.port && parsed.token) {
          return parsed;
        }
      } catch {
        // retry while file is being written
      }
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${bridgeFile}`);
}

describe("PetStateMachine defensive plain-object guards", () => {
  let unitDataDir;

  before(() => {
    unitDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "gemini-pet-unit-"));
  });

  after(() => {
    if (unitDataDir && fs.existsSync(unitDataDir)) {
      fs.rmSync(unitDataDir, { recursive: true, force: true });
    }
  });

  it("handles null, undefined, arrays, and primitives in updateSettings", () => {
    const machine = new PetStateMachine(null, { dataDir: unitDataDir });
    try {
      const initial = { ...machine.settings };
      for (const badInput of [null, undefined, [], "text", 123, true]) {
        const result = machine.updateSettings(badInput);
        assert.deepEqual(result, initial);
      }
      const updated = machine.updateSettings({ visible: false, scale: 1.25 });
      assert.equal(updated.visible, false);
      assert.equal(updated.scale, 1.25);
    } finally {
      machine.destroy();
    }
  });

  it("handles null, undefined, arrays, and primitives in handleHookEvent", () => {
    const machine = new PetStateMachine(null, { dataDir: unitDataDir });
    try {
      for (const badInput of [null, undefined, [], "text", 123, false]) {
        assert.doesNotThrow(() => machine.handleHookEvent(badInput));
      }
      machine.handleHookEvent({ event: "SessionStart", conversationId: "conv-1" });
      assert.equal(machine.state.lastConversationId, "conv-1");
      assert.equal(machine.state.mood, "idle");
    } finally {
      machine.destroy();
    }
  });

  it("handles null extra in handleInteraction preview", () => {
    const machine = new PetStateMachine(null, { dataDir: unitDataDir });
    try {
      assert.doesNotThrow(() => machine.handleInteraction("preview", null));
      assert.doesNotThrow(() => machine.handleInteraction("preview", []));
      assert.doesNotThrow(() => machine.handleInteraction("preview", "happy"));
      assert.equal(machine.state.mood, "idle");
    } finally {
      machine.destroy();
    }
  });
});

describe("pet_host bridge validation, play-clip allowlist, URL guards, and Range handling", () => {
  let tmpHome;
  let proc;
  let port;
  let token;
  let exited = false;
  let stderrOutput = "";

  before(async () => {
    tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "gemini-pet-test-"));
    const bridgeFile = path.join(tmpHome, ".gemini", "antigravity", "gemini-pet", "bridge.json");
    proc = spawn(process.execPath, [MAIN_MJS, "--standalone", "--no-overlay"], {
      env: { ...process.env, HOME: tmpHome },
      stdio: ["ignore", "pipe", "pipe"],
    });
    proc.stderr.on("data", (d) => {
      stderrOutput += String(d);
    });
    proc.on("exit", () => {
      exited = true;
    });
    const bridge = await waitForBridgeFile(bridgeFile);
    port = bridge.port;
    token = bridge.token;
  });

  after(async () => {
    if (proc && !exited) {
      proc.kill("SIGTERM");
      await new Promise((r) => proc.once("exit", r));
    }
    if (tmpHome) {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    }
  });

  const jsonEndpoints = ["/api/settings", "/api/hook-event", "/api/interact", "/api/play-clip"];
  const invalidPayloads = ["null", "[]", '"text"', "123", "true", "{bad json"];

  for (const endpoint of jsonEndpoints) {
    it(`rejects non-object and malformed JSON on POST ${endpoint} with HTTP 400`, async () => {
      for (const body of invalidPayloads) {
        const res = await httpRequest({
          port,
          method: "POST",
          reqPath: endpoint,
          headers: {
            "Content-Type": "application/json",
            "X-Pet-Token": token,
          },
          body,
        });
        assert.equal(res.status, 400, `${endpoint} with ${body} should return 400`);
        assert.deepEqual(res.json, { error: "invalid_json" });
        assert.ok(!res.text.includes("main.mjs"), "response must not leak file paths");
        assert.ok(!res.text.includes("at "), "response must not leak stack traces");
      }
      assert.equal(exited, false, "pet_host process must remain alive");
    });
  }

  for (const endpoint of ["/api/settings", "/api/hook-event", "/api/interact"]) {
    it(`preserves empty POST body behavior on ${endpoint}`, async () => {
      const res = await httpRequest({
        port,
        method: "POST",
        reqPath: endpoint,
        headers: {
          "Content-Type": "application/json",
          "X-Pet-Token": token,
        },
        body: "",
      });
      assert.equal(res.status, 200, `${endpoint} with empty body should return 200`);
      assert.equal(res.json?.ok, true);
    });
  }

  it("enforces local animation allowlist on POST /api/play-clip and SSE broadcasts", async () => {
    const manifestRes = await httpRequest({
      port,
      reqPath: "/api/media-manifest",
      headers: { "X-Pet-Token": token },
    });
    assert.equal(manifestRes.status, 200);
    const validUrl = manifestRes.json?.manifest?.alert?.[0] || Object.values(manifestRes.json?.manifest || {})[0]?.[0];
    assert.ok(validUrl && validUrl.startsWith("/animations/"), "expected at least one scanned animation clip");

    const badUrls = [
      "",
      "http://127.0.0.1:1/inert.mov",
      "https://evil.example/a.mov",
      "//evil.example/a.mov",
      "/animations/../sprites/idle.png",
      "/animations/idle/nonexistent_999.mov",
    ];
    for (const url of badUrls) {
      const res = await httpRequest({
        port,
        method: "POST",
        reqPath: "/api/play-clip",
        headers: { "Content-Type": "application/json", "X-Pet-Token": token },
        body: JSON.stringify({ url }),
      });
      assert.equal(res.status, 400, `play-clip with ${url} should return 400`);
      assert.deepEqual(res.json, { ok: false, error: "invalid_clip_url" });
    }

    const emptyRes = await httpRequest({
      port,
      method: "POST",
      reqPath: "/api/play-clip",
      headers: { "Content-Type": "application/json", "X-Pet-Token": token },
      body: "",
    });
    assert.equal(emptyRes.status, 400);
    assert.deepEqual(emptyRes.json, { ok: false, error: "invalid_clip_url" });

    const okRes = await httpRequest({
      port,
      method: "POST",
      reqPath: "/api/play-clip",
      headers: { "Content-Type": "application/json", "X-Pet-Token": token },
      body: JSON.stringify({ url: validUrl }),
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(okRes.json, { ok: true });
  });

  it("preserves valid JSON object payloads and enforces 0o600 settings.json permissions", async () => {
    const settingsRes = await httpRequest({
      port,
      method: "POST",
      reqPath: "/api/settings",
      headers: { "Content-Type": "application/json", "X-Pet-Token": token },
      body: JSON.stringify({ visible: false, scale: 1.2 }),
    });
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.json?.ok, true);
    assert.equal(settingsRes.json?.settings?.visible, false);
    assert.equal(settingsRes.json?.settings?.scale, 1.2);

    const settingsPath = path.join(tmpHome, ".gemini", "antigravity", "gemini-pet", "settings.json");
    assert.equal(fs.statSync(settingsPath).mode & 0o777, 0o600, "settings.json must be mode 0o600");

    const hookRes = await httpRequest({
      port,
      method: "POST",
      reqPath: "/api/hook-event",
      headers: { "Content-Type": "application/json", "X-Pet-Token": token },
      body: JSON.stringify({ event: "PreInvocation", invocationNum: 1 }),
    });
    assert.equal(hookRes.status, 200);
    assert.equal(hookRes.json?.ok, true);

    const interactRes = await httpRequest({
      port,
      method: "POST",
      reqPath: "/api/interact",
      headers: { "Content-Type": "application/json", "X-Pet-Token": token },
      body: JSON.stringify({ action: "pet" }),
    });
    assert.equal(interactRes.status, 200);
    assert.equal(interactRes.json?.ok, true);
    assert.equal(interactRes.json?.state?.mood, "happy");
  });

  it("rejects oversized POST body (>65536 bytes) with Content-Length and chunked UTF-8 as HTTP 413", async () => {
    const oversized = JSON.stringify({ pad: "a".repeat(70000) });
    const res1 = await httpRequest({
      port,
      method: "POST",
      reqPath: "/api/settings",
      headers: { "Content-Type": "application/json", "X-Pet-Token": token },
      body: oversized,
    });
    assert.equal(res1.status, 413);
    assert.deepEqual(res1.json, { error: "payload_too_large" });

    const oversizedUtf8 = JSON.stringify({ pad: "哈".repeat(25000) });
    assert.ok(oversizedUtf8.length < 65536);
    assert.ok(Buffer.byteLength(oversizedUtf8, "utf8") > 65536);
    const res2 = await httpRequest({
      port,
      method: "POST",
      reqPath: "/api/settings",
      headers: { "Content-Type": "application/json", "X-Pet-Token": token },
      body: oversizedUtf8,
      chunked: true,
    });
    assert.equal(res2.status, 413);
    assert.deepEqual(res2.json, { error: "payload_too_large" });
    assert.equal(exited, false);
  });

  it("rejects malformed URLs, bad percent-encoding, and null bytes with HTTP 400", async () => {
    for (const rawTarget of ["//[", "/pet/%", "/animations/%E0%A4%A", "/pet/%00"]) {
      const res = await sendRawGet(port, rawTarget);
      assert.equal(res.status, 400, `${rawTarget} should return 400`);
    }
    assert.equal(exited, false);
  });

  it("validates HTTP Range headers on video assets (206 valid/suffix, 416 unsatisfiable, 200 multi-range)", async () => {
    const clipPath = "/animations/alert/beckon.mov";

    const r1 = await httpRequest({ port, reqPath: clipPath, headers: { Range: "bytes=0-15" } });
    assert.equal(r1.status, 206);
    assert.equal(r1.buf.length, 16);
    assert.match(String(r1.headers["content-range"] || ""), /^bytes 0-15\/\d+$/);

    const rSuffix = await httpRequest({ port, reqPath: clipPath, headers: { Range: "bytes=-64" } });
    assert.equal(rSuffix.status, 206);
    assert.equal(rSuffix.buf.length, 64);

    for (const badRange of ["bytes=999999999-", "bytes=10-5", "bytes=-0", "bytes=-"]) {
      const rBad = await httpRequest({ port, reqPath: clipPath, headers: { Range: badRange } });
      assert.equal(rBad.status, 416, `${badRange} should return 416`);
      assert.match(String(rBad.headers["content-range"] || ""), /^bytes \*\/\d+$/);
    }

    const rMulti = await httpRequest({ port, reqPath: clipPath, headers: { Range: "bytes=0-1, 2-3" } });
    assert.equal(rMulti.status, 200);
    assert.equal(exited, false);
  });

  it("keeps GET /api/status healthy (HTTP 200) after all error cases", async () => {
    const res = await httpRequest({
      port,
      reqPath: "/api/status",
      headers: { "X-Pet-Token": token },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json?.ok, true);
    assert.equal(exited, false, `pet_host exited unexpectedly. stderr:\n${stderrOutput}`);
  });
});
