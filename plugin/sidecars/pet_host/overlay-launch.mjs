/**
 * Non-secret CLI argument & private stdin bootstrap helpers for launching GeminiPetOverlay.
 */

export function buildOverlayArgs({
  bridgePort,
  parentPid = process.pid,
  isStandalone = false,
  bridgeFile = "",
}) {
  const bridgeBase = `http://127.0.0.1:${bridgePort}`;
  const args = [
    "--bridge",
    bridgeBase,
    "--parent-pid",
    String(parentPid),
  ];
  if (bridgeFile) {
    args.push("--bridge-file", bridgeFile);
  }
  if (!isStandalone) {
    args.push("--watch-antigravity");
  }
  return args;
}

export function buildOverlayStdinPayload(token) {
  return `${JSON.stringify({ token })}\n`;
}

export function formatStandaloneBanner(bridgePort, bridgeFile) {
  return `[pet_host standalone] control center: http://127.0.0.1:${bridgePort}/panel/ (read auth token from ${bridgeFile})`;
}
