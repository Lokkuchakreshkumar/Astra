import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Probes (server-side) for the best Chrome to hand to the chrome-devtools
// MCP, in priority order:
//   1. the user's REAL Chrome profile — when remote debugging is enabled
//      (chrome://inspect/#remote-debugging writes DevToolsActivePort)
//   2. the dedicated astra debug profile on :9222
//   3. let the MCP launch its own window (desktop with DISPLAY works)
// The client refetches this per task, so enabling debugging later just works.

export const dynamic = "force-dynamic";

const BASE_ARGS = [
  "-y",
  "chrome-devtools-mcp@latest",
  "--allow-unrestricted-paths",
  "--no-usage-statistics",
];

function chromeConfig(extraArgs, attach, port) {
  return {
    attach,
    port: port ?? null,
    config: {
      command: "npx",
      args: [...BASE_ARGS, ...extraArgs],
      transport: "stdio",
      enabled: true,
    },
  };
}

async function portAlive(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
      signal: AbortSignal.timeout(1200),
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

function realProfileDebugPort() {
  try {
    const marker = path.join(os.homedir(), ".config", "google-chrome", "DevToolsActivePort");
    const port = parseInt(fs.readFileSync(marker, "utf8").split("\n")[0].trim(), 10);
    return Number.isFinite(port) ? port : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const realPort = realProfileDebugPort();
  if (realPort && (await portAlive(realPort))) {
    return Response.json(
      chromeConfig(["--browserUrl", `http://127.0.0.1:${realPort}`], "real-profile", realPort)
    );
  }
  if (await portAlive(9222)) {
    return Response.json(
      chromeConfig(["--browserUrl", "http://127.0.0.1:9222"], "dedicated-profile", 9222)
    );
  }
  // Fallback standalone launch: pass --headless when running without an X server (Linux/WSL/cloud)
  // or when headless mode is preferred.
  const extraArgs = [];
  if (
    process.env.CHROME_HEADLESS === "true" ||
    !process.env.DISPLAY ||
    process.env.HEADLESS === "true" ||
    process.env.HEADLESS !== "false"
  ) {
    extraArgs.push("--headless");
  }
  return Response.json(chromeConfig(extraArgs, "launch", null));
}
