/**
 * Browser Agent (Phase 10) — secure navigation, extraction, interaction,
 * and screenshots via Playwright (Apache-2.0).
 *
 * Security posture:
 * - Every navigation and every sub-request crosses the domain policy
 *   (page.route interception) — disallowed domains never load, including
 *   subresources and redirects resolved by the page itself.
 * - Downloads are policy-checked: denied by default; when allowed, they
 *   land in a workspace quarantine dir with size caps.
 * - Each browser session is an isolated incognito context (cookies/storage
 *   never shared) and is destroyed on close.
 * - Screenshots and snapshots are artifacts linked to the task trace.
 */
import fs from "node:fs";
import path from "node:path";
import { hostMatches } from "../net/egress.js";

export class BrowserError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const DEFAULT_BROWSER_POLICY = {
  allowedHosts: [], // empty = deny all navigation
  blockedSchemes: ["chrome:", "file:", "about:", "javascript:", "data:"],
  allowDownloads: false,
  downloadDir: null, // required when allowDownloads
  maxDownloadBytes: 20 * 1024 * 1024,
  navigationTimeoutMs: 30_000,
  maxSnapshotChars: 8_000,
};

/**
 * @param playwright the playwright module (injected for testability)
 * @param policy domain/download policy
 * @param onEvent trace/audit hook
 */
export async function createBrowserSession({ playwright, policy: overrides = {}, onEvent = () => {}, userAgent } = {}) {
  if (!playwright?.chromium) throw new BrowserError("BROWSER_UNAVAILABLE", "playwright is required");
  const policy = { ...DEFAULT_BROWSER_POLICY, ...overrides };
  if (policy.allowDownloads && !policy.downloadDir) {
    throw new BrowserError("BROWSER_POLICY_INVALID", "downloadDir required when downloads are allowed");
  }

  let browser;
  try {
    browser = await playwright.chromium.launch({ headless: true });
  } catch (err) {
    throw new BrowserError("BROWSER_UNAVAILABLE", `browser launch failed: ${String(err?.message ?? err).slice(0, 200)}`);
  }
  const context = await browser.newContext({
    userAgent: userAgent ?? "AstraHarness/1.0 (+policy-controlled agent)",
    acceptDownloads: policy.allowDownloads,
  });

  function assertNavigationAllowed(urlString) {
    let url;
    try {
      url = new URL(urlString);
    } catch {
      throw new BrowserError("BROWSER_URL_INVALID", "invalid URL");
    }
    if (policy.blockedSchemes.includes(url.protocol)) {
      throw new BrowserError("BROWSER_SCHEME_BLOCKED", `scheme ${url.protocol} is blocked`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new BrowserError("BROWSER_SCHEME_BLOCKED", `scheme ${url.protocol} is not navigable`);
    }
    const host = url.hostname.toLowerCase();
    if (!policy.allowedHosts.some((p) => hostMatches(host, p))) {
      throw new BrowserError("BROWSER_DOMAIN_BLOCKED", `domain ${host} is not on the browser allowlist`);
    }
    return url;
  }

  // Intercept every sub-request: the domain policy applies to the whole
  // page graph, not just top-level navigation.
  await context.route("**/*", (route) => {
    const reqUrl = route.request().url();
    try {
      assertNavigationAllowed(reqUrl);
      route.continue();
    } catch {
      onEvent({ type: "browser.request_blocked", url: reqUrl.slice(0, 300) });
      route.abort();
    }
  });

  let page = await context.newPage();
  let closed = false;

  const session = {
    policy,

    async navigate(url, { timeoutMs } = {}) {
      assertNavigationAllowed(url);
      onEvent({ type: "browser.navigate", url: String(url).slice(0, 300) });
      try {
        await page.goto(url, { timeout: timeoutMs ?? policy.navigationTimeoutMs, waitUntil: "domcontentloaded" });
      } catch (err) {
        throw new BrowserError("BROWSER_NAVIGATION_FAILED", `navigation failed: ${String(err?.message ?? err).slice(0, 200)}`);
      }
      return { url: page.url(), title: await page.title() };
    },

    /** Text snapshot of the page (bounded), for agent consumption. */
    async snapshot({ maxChars } = {}) {
      const text = await page.evaluate(() => document.body?.innerText ?? "");
      const cap = maxChars ?? policy.maxSnapshotChars;
      return {
        url: page.url(),
        title: await page.title(),
        text: text.slice(0, cap),
        truncated: text.length > cap,
      };
    },

    async click(selector) {
      await page.click(selector, { timeout: policy.navigationTimeoutMs });
      onEvent({ type: "browser.click", selector: String(selector).slice(0, 200) });
      return { url: page.url() };
    },

    async type(selector, text) {
      await page.fill(selector, String(text), { timeout: policy.navigationTimeoutMs });
      onEvent({ type: "browser.type", selector: String(selector).slice(0, 200), length: String(text).length });
    },

    /** Screenshot → saved under dir, path returned (artifact linking). */
    async screenshot({ dir, name = `shot-${Date.now()}.png`, fullPage = false } = {}) {
      if (!dir) throw new BrowserError("BROWSER_SCREENSHOT_DIR", "screenshot dir is required");
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, path.basename(name));
      await page.screenshot({ path: file, fullPage });
      onEvent({ type: "browser.screenshot", file });
      return { file, url: page.url() };
    },

    /**
     * Download guard: pass a download-triggering action; the download is
     * saved into the quarantine dir or rejected per policy.
     */
    async performDownload(action) {
      if (!policy.allowDownloads) {
        throw new BrowserError("BROWSER_DOWNLOAD_BLOCKED", "downloads are disabled by policy");
      }
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: policy.navigationTimeoutMs }),
        action(),
      ]);
      const suggested = download.suggestedFilename() ?? "download.bin";
      const target = path.join(policy.downloadDir, path.basename(suggested));
      fs.mkdirSync(policy.downloadDir, { recursive: true });
      await download.saveAs(target);
      const size = fs.statSync(target).size;
      if (size > policy.maxDownloadBytes) {
        fs.unlinkSync(target);
        throw new BrowserError("BROWSER_DOWNLOAD_TOO_LARGE", `download exceeds ${policy.maxDownloadBytes} bytes`);
      }
      onEvent({ type: "browser.download", file: target, size });
      return { file: target, size };
    },

    url: () => page.url(),

    /** Destroy the session: context + browser, cookies/storage gone. */
    async close() {
      if (closed) return;
      closed = true;
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
      onEvent({ type: "browser.closed" });
    },
  };

  return session;
}

/** Register browser tools on the tool registry (Phase 10 + 06). */
export function registerBrowserTools(registry, { sessionFactory, artifactDir }) {
  const tools = [
    {
      name: "browser.navigate",
      description: "Navigate the controlled browser to an allowlisted URL.",
      schema: {
        type: "object", additionalProperties: false, required: ["url"],
        properties: { url: { type: "string", format: "uri", maxLength: 2000 } },
      },
      risk: "medium",
      permissions: ["browser:navigate"],
      handler: async ({ url }) => {
        const s = await sessionFactory();
        const r = await s.navigate(url);
        return { resultInline: JSON.stringify(r) };
      },
    },
    {
      name: "browser.snapshot",
      description: "Extract a bounded text snapshot of the current page.",
      schema: { type: "object", additionalProperties: false, properties: {} },
      risk: "low",
      permissions: ["browser:read"],
      handler: async () => {
        const s = await sessionFactory();
        const r = await s.snapshot();
        return { resultInline: JSON.stringify(r) };
      },
    },
    {
      name: "browser.screenshot",
      description: "Capture a screenshot artifact of the current page.",
      schema: {
        type: "object", additionalProperties: false,
        properties: { name: { type: "string", maxLength: 120 } },
      },
      risk: "low",
      permissions: ["browser:read"],
      handler: async ({ name }) => {
        const s = await sessionFactory();
        const r = await s.screenshot({ dir: artifactDir, name });
        return { resultInline: JSON.stringify(r) };
      },
    },
  ];
  for (const t of tools) {
    registry.register(
      {
        name: t.name, v: 1, version: "1.0.0", description: t.description,
        inputSchema: t.schema, outputSchema: { type: "object" },
        risk: t.risk, permissions: t.permissions, timeoutMs: 45_000,
        network: "allowlist", idempotent: false, requiresApproval: false,
        audit: { recordArgs: true, recordResult: true, redactFields: [] },
      },
      t.handler
    );
  }
}
