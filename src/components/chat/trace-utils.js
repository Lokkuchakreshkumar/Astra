// Shared trace vocabulary → presentation helpers.
// Used by ToolChips (diffs) and Thinking's coding variant (tool rows).

export const countLines = (text) => (text ? String(text).split("\n").length : 0);

export const basename = (path) => {
  const clean = String(path ?? "");
  const afterWorkspace = clean.split("/workspaces/").pop();
  let parts = (afterWorkspace.includes("/") ? afterWorkspace : clean).split("/").filter(Boolean);
  if (parts[0] === "sessions") parts = parts.slice(parts.length > 2 ? 2 : 1); // drop the session-id segment
  return parts.slice(-2).join("/");
};

export function parseArgs(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// What a tool call looks like as a row.
export function describe(tool, args) {
  const command = args.command ?? "";
  if (tool === "terminal") {
    return { icon: "run", label: "Run", chip: command || args.summary || "command", mono: true };
  }
  if (tool === "file_editor") {
    if (command === "view") return { icon: "read", label: "Read", chip: basename(args.path), mono: true };
    if (command === "create") {
      return {
        icon: "write",
        label: `Write ${countLines(args.file_text)} lines`,
        chip: basename(args.path),
        mono: true,
      };
    }
    return { icon: "write", label: "Edit", chip: basename(args.path), mono: true };
  }
  if (tool === "task_tracker") return { icon: "check", label: "Plan", chip: "task list", mono: false };
  if (tool === "finish") return { icon: "check", label: "Finish", chip: args.summary || "wrap up", mono: false };

  // Chrome DevTools MCP Tools (real 29-tool suite)
  if (tool === "navigate_page") return { icon: "globe", label: "Navigate", chip: args.url || "web page", mono: true };
  if (tool === "new_page") return { icon: "globe", label: "New Tab", chip: args.url || "blank", mono: true };
  if (tool === "close_page") return { icon: "globe", label: "Close Tab", chip: args.pageId || "", mono: true };
  if (tool === "select_page") return { icon: "globe", label: "Switch Tab", chip: args.pageId || "", mono: true };
  if (tool === "list_pages") return { icon: "globe", label: "List Tabs", chip: "active tabs", mono: false };
  if (tool === "click") return { icon: "run", label: "Click", chip: args.selector || args.text || "element", mono: true };
  if (tool === "drag") return { icon: "run", label: "Drag", chip: `${args.from || ""} → ${args.to || ""}`, mono: true };
  if (tool === "hover") return { icon: "run", label: "Hover", chip: args.selector || "element", mono: true };
  if (tool === "fill" || tool === "type_text") return { icon: "write", label: "Type", chip: args.selector || args.text || args.value || "", mono: true };
  if (tool === "fill_form") return { icon: "write", label: "Fill Form", chip: "form fields", mono: false };
  if (tool === "press_key") return { icon: "run", label: "Press Key", chip: args.key || "", mono: true };
  if (tool === "take_snapshot") return { icon: "read", label: "Inspect DOM", chip: args.selector || "DOM snapshot", mono: true };
  if (tool === "take_screenshot") return { icon: "read", label: "Screenshot", chip: args.format || "viewport", mono: false };
  if (tool === "resize_page") return { icon: "run", label: "Resize Viewport", chip: `${args.width || ""}x${args.height || ""}`, mono: true };
  if (tool === "emulate") return { icon: "run", label: "Emulate", chip: args.device || "device", mono: true };
  if (tool === "evaluate_script") return { icon: "run", label: "Run JS", chip: (args.function || args.script || "").slice(0, 40), mono: true };
  if (tool === "get_console_message" || tool === "list_console_messages") return { icon: "read", label: "Console Logs", chip: "browser console", mono: false };
  if (tool === "get_network_request" || tool === "list_network_requests") return { icon: "globe", label: "Network Traffic", chip: "network requests", mono: false };
  if (tool === "handle_dialog") return { icon: "check", label: "Dialog", chip: args.action || "accept", mono: false };
  if (tool === "wait_for") return { icon: "run", label: "Wait", chip: args.selector || `${args.timeout || ""}ms`, mono: true };
  if (tool === "upload_file") return { icon: "write", label: "Upload File", chip: args.filePath || "file", mono: true };
  if (tool === "lighthouse_audit") return { icon: "check", label: "Lighthouse", chip: "performance audit", mono: false };
  if (tool === "performance_start_trace" || tool === "performance_stop_trace" || tool === "performance_analyze_insight") return { icon: "check", label: "Performance", chip: "DevTools trace", mono: false };
  if (tool === "take_heapsnapshot") return { icon: "read", label: "Heap Snapshot", chip: "memory profile", mono: false };

  // Generic MCP & Browser fallback
  const t = String(tool || "").toLowerCase();
  if (t.includes("devtools") || t.includes("puppeteer") || t.includes("chrome") || t.includes("browser") || t.includes("navigate")) {
    const action = args.url || args.selector || args.action || args.script || args.command || args.summary || "";
    return {
      icon: "globe",
      label: t.includes("navigate") ? "Navigate" : t.includes("inspect") ? "Inspect DOM" : t.includes("screenshot") ? "Screenshot" : "DevTools",
      chip: String(action).slice(0, 60),
      mono: true,
    };
  }

  return { icon: "run", label: tool, chip: args.summary || command || "", mono: true };
}

/**
 * Tool events → Thinking "coding" rows.
 * Each row: { primary, secondary, mono, add?, del?, state: "active" | "done" | "failed" }
 * `active` is the in-flight call (spinner); failed carries an error/deny.
 */
export function codingRows(events, { running = false } = {}) {
  const rows = [];
  const lastMatch = (tool) => [...rows].reverse().find((r) => r.tool === tool) ?? rows[rows.length - 1];

  for (const event of events) {
    if (event.kind === "tool_call") {
      const args = parseArgs(event.args);
      const d = describe(event.tool, args);
      const row = {
        primary: d.label,
        secondary: d.chip,
        mono: d.mono,
        tool: event.tool,
        args,
        state: "active",
      };
      if (event.tool === "file_editor") {
        if (args.command === "create" && args.file_text) {
          row.add = countLines(args.file_text);
          row.del = 0;
        } else if (args.old_str || args.new_str) {
          row.add = countLines(args.new_str);
          row.del = countLines(args.old_str);
        }
      }
      rows.push(row);
    } else if (event.kind === "policy") {
      const row = lastMatch(event.tool);
      if (row && !event.allow) row.state = "failed";
    } else if (event.kind === "observation") {
      const row = lastMatch(event.tool);
      if (row) row.state = event.isError ? "failed" : "done";
    } else if (event.kind === "error") {
      const row = rows[rows.length - 1];
      if (row) row.state = "failed";
    }
  }

  if (!running) {
    for (const row of rows) if (row.state === "active") row.state = "done";
  }
  return rows;
}

// Reasoning prose → step-like rows for the Thinking "reasoning" variant.
export function reasoningRows(text, cap = 12) {
  if (!text) return [];
  const parts = String(text)
    .split(/\n{2,}|(?=^\s*(?:\d+[.)]|[-*•])\s)/m)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 2);
  // While streaming, the head is where the action is; cap the tail of long traces.
  return parts.slice(0, cap).map((p) => ({ primary: p }));
}
