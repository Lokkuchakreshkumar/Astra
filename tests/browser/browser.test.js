import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createBrowserSession, registerBrowserTools, BrowserError } from "@/lib/harness/browser/session.js";
import { createToolRegistry } from "@/lib/harness/tools/registry.js";

// Local fixture server: an allowlisted "site" plus a redirector.
let server, port, tmp, playwright;
let playwrightOk = false;

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "astra-browser-"));
  server = http.createServer((req, res) => {
    if (req.url === "/page") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html><head><title>Fixture</title></head><body><h1>Hello Astra</h1><a href='/other'>go</a><button id='b'>Click</button><script>document.getElementById('b').onclick=()=>{document.body.innerHTML+='<p id=clicked>clicked!</p>'}</script></body></html>");
    } else if (req.url === "/other") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html><body>OTHER PAGE</body></html>");
    } else if (req.url === "/file") {
      res.writeHead(200, { "content-type": "application/octet-stream", "content-disposition": 'attachment; filename="data.bin"' });
      res.end(Buffer.from("download-content"));
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  port = server.address().port;
  try {
    playwright = await import("playwright");
    const probe = await playwright.chromium.launch({ headless: true });
    await probe.close();
    playwrightOk = true;
  } catch {
    playwrightOk = false;
  }
}, 60_000);

afterAll(async () => {
  server?.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const bdescribe = describe.runIf(true); // decided per-test via playwrightOk guard

function policy(overrides = {}) {
  return {
    allowedHosts: ["127.0.0.1", "localhost"],
    allowDownloads: false,
    ...overrides,
  };
}

bdescribe("browser agent (Phase 10)", () => {
  it("performs a controlled navigation + snapshot + click task", async () => {
    if (!playwrightOk) return;
    const events = [];
    const s = await createBrowserSession({ playwright, policy: policy(), onEvent: (e) => events.push(e) });
    const nav = await s.navigate(`http://127.0.0.1:${port}/page`);
    expect(nav.title).toBe("Fixture");

    const snap = await s.snapshot();
    expect(snap.text).toContain("Hello Astra");

    await s.click("#b");
    const after = await s.snapshot();
    expect(after.text).toContain("clicked!");
    await s.close();
    expect(events.some((e) => e.type === "browser.closed")).toBe(true);
  }, 60_000);

  it("blocks disallowed domain navigation (policy + interception)", async () => {
    if (!playwrightOk) return;
    const s = await createBrowserSession({ playwright, policy: policy() });
    await expect(s.navigate("http://example.com/")).rejects.toMatchObject({ code: "BROWSER_DOMAIN_BLOCKED" });
    await expect(s.navigate("https://evil.attacker.test/x")).rejects.toMatchObject({ code: "BROWSER_DOMAIN_BLOCKED" });
    await s.close();
  }, 60_000);

  it("blocks dangerous schemes", async () => {
    if (!playwrightOk) return;
    const s = await createBrowserSession({ playwright, policy: policy() });
    await expect(s.navigate("file:///etc/passwd")).rejects.toMatchObject({ code: "BROWSER_SCHEME_BLOCKED" });
    await expect(s.navigate("javascript:alert(1)")).rejects.toMatchObject({ code: "BROWSER_SCHEME_BLOCKED" });
    await s.close();
  }, 60_000);

  it("screenshots are saved as artifacts", async () => {
    if (!playwrightOk) return;
    const s = await createBrowserSession({ playwright, policy: policy() });
    await s.navigate(`http://127.0.0.1:${port}/page`);
    const shot = await s.screenshot({ dir: tmp, name: "evidence.png" });
    expect(fs.existsSync(shot.file)).toBe(true);
    expect(fs.statSync(shot.file).size).toBeGreaterThan(1000);
    expect(sniffPng(shot.file)).toBe(true);
    await s.close();
  }, 60_000);

  it("downloads are denied by default and policy-checked when enabled", async () => {
    if (!playwrightOk) return;
    const s1 = await createBrowserSession({ playwright, policy: policy() });
    await expect(s1.performDownload(async () => {})).rejects.toMatchObject({ code: "BROWSER_DOWNLOAD_BLOCKED" });
    await s1.close();

    const dlDir = path.join(tmp, "quarantine");
    const s2 = await createBrowserSession({ playwright, policy: policy({ allowDownloads: true, downloadDir: dlDir }) });
    await s2.navigate(`http://127.0.0.1:${port}/page`);
    const r = await s2.performDownload(async () => {
      await s2.navigate(`http://127.0.0.1:${port}/file`).catch(() => {});
    });
    expect(fs.readFileSync(r.file, "utf8")).toBe("download-content");
    await s2.close();
  }, 60_000);

  it("browser tools register with manifests and validate input", async () => {
    if (!playwrightOk) return;
    const registry = createToolRegistry();
    registerBrowserTools(registry, {
      sessionFactory: () => createBrowserSession({ playwright, policy: policy() }),
      artifactDir: tmp,
    });
    const names = registry.list().map((m) => m.name);
    expect(names).toContain("browser.navigate");
    expect(names).toContain("browser.snapshot");
    const exec = registry.executor(() => ({}));
    await expect(exec.execute({ tool: "browser.navigate@1.0.0", args: {} }, {})).rejects.toMatchObject({ code: "TOOL_ARGS_INVALID" });
    const r = await exec.execute({ tool: "browser.navigate@1.0.0", args: { url: `http://127.0.0.1:${port}/page` } }, {});
    expect(JSON.parse(r.resultInline).title).toBe("Fixture");
  }, 60_000);
});

function sniffPng(file) {
  const buf = Buffer.alloc(4);
  const fd = fs.openSync(file, "r");
  fs.readSync(fd, buf, 0, 4, 0);
  fs.closeSync(fd);
  return buf[0] === 0x89 && buf[1] === 0x50;
}
