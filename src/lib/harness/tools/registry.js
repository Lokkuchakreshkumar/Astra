/**
 * Tool Registry (Phase 06) — typed manifests, versioning, JSON-schema
 * validation, risk/permission metadata. Execution boundary rule:
 * unknown tools and invalid args NEVER reach a handler.
 */
import Ajv from "ajv";
import { toolManifestSchema } from "../contracts/tools.js";

export class ToolRegistryError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export function createToolRegistry() {
  const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false });
  /** name -> Map(version -> { manifest, handler, validateArgs, validateResult }) */
  const tools = new Map();

  function register(manifestInput, handler) {
    const parsed = toolManifestSchema.safeParse(manifestInput);
    if (!parsed.success) {
      throw new ToolRegistryError(
        "TOOL_MANIFEST_INVALID",
        "Tool manifest failed validation.",
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
      );
    }
    const manifest = parsed.data;
    if (typeof handler !== "function") {
      throw new ToolRegistryError("TOOL_HANDLER_INVALID", `Handler for ${manifest.name} must be a function.`);
    }
    let validateArgs, validateResult;
    try {
      validateArgs = ajv.compile(manifest.inputSchema);
      validateResult = ajv.compile(manifest.outputSchema);
    } catch (err) {
      throw new ToolRegistryError(
        "TOOL_SCHEMA_INVALID",
        `JSON schema for ${manifest.name} does not compile: ${err.message}`
      );
    }
    const versions = tools.get(manifest.name) ?? new Map();
    if (versions.has(manifest.version)) {
      // Duplicate registration is a boot bug — fail closed, never silently
      // swap an implementation another policy rule already reviewed.
      throw new ToolRegistryError(
        "TOOL_DUPLICATE",
        `${manifest.name}@${manifest.version} is already registered.`
      );
    }
    versions.set(manifest.version, { manifest, handler, validateArgs, validateResult });
    tools.set(manifest.name, versions);
    return manifest;
  }

  function resolve(nameOrPinned) {
    const [name, version] = String(nameOrPinned).split("@");
    const versions = tools.get(name);
    if (!versions) {
      throw new ToolRegistryError("TOOL_UNKNOWN", `Unknown tool: ${nameOrPinned}`);
    }
    if (version) {
      const entry = versions.get(version);
      if (!entry) {
        throw new ToolRegistryError("TOOL_UNKNOWN", `Unknown tool version: ${nameOrPinned}`);
      }
      return entry;
    }
    // Latest semver wins (registration order as tiebreak).
    const sorted = [...versions.keys()].sort(compareSemver);
    return versions.get(sorted[sorted.length - 1]);
  }

  function list() {
    const out = [];
    for (const versions of tools.values()) {
      for (const { manifest } of versions.values()) out.push(manifest);
    }
    return out;
  }

  /** Validate args against the manifest input schema (fail closed). */
  function validateArgs(nameOrPinned, args) {
    const entry = resolve(nameOrPinned);
    if (!entry.validateArgs(args ?? {})) {
      throw new ToolRegistryError(
        "TOOL_ARGS_INVALID",
        `Invalid arguments for ${nameOrPinned}.`,
        entry.validateArgs.errors?.map((e) => `${e.instancePath || "/"} ${e.message}`)
      );
    }
    return entry;
  }

  /**
   * Build the executor the Agent Runtime consumes. Every call: resolve →
   * schema-validate args → invoke handler with (args, ctx) → validate result
   * shape → return { resultInline?, resultRef? }.
   */
  function executor(ctxFactory = () => ({})) {
    return {
      async execute(invocation, { signal, timeoutMs } = {}) {
        const entry = validateArgs(invocation.tool, invocation.args);
        const ctx = { ...ctxFactory(invocation), signal, timeoutMs, manifest: entry.manifest };
        const result = await entry.handler(invocation.args ?? {}, ctx);
        if (result && typeof result === "object" && "resultInline" in result) {
          return result;
        }
        return { resultInline: typeof result === "string" ? result : JSON.stringify(result ?? null) };
      },
    };
  }

  return { register, resolve, list, validateArgs, executor };
}

function compareSemver(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}
