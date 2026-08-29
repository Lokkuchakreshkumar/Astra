import { getHarness } from "@/lib/harness/server";
import { rateLimitResponse } from "@/lib/harness/net/http-hardening";

// GET /api/harness/events — real-time SSE stream of harness events and logs.
// Supports query params: taskId, category, severity, minSeverity, limit.
export async function GET(request) {
  const limited = rateLimitResponse(request.headers.get("x-astra-actor") ?? "operator");
  if (limited) return limited;

  const url = new URL(request.url);
  const taskId = url.searchParams.get("taskId") || undefined;
  const category = url.searchParams.get("category") || undefined;
  const severity = url.searchParams.get("severity") || undefined;
  const minSeverity = url.searchParams.get("minSeverity") || undefined;
  const limitParam = parseInt(url.searchParams.get("limit") ?? "50", 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 50;

  const filter = { taskId, category, severity, minSeverity };
  const harness = await getHarness();
  const broadcaster = harness.broadcaster;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;

      const send = (obj) => {
        if (closed) return;
        try {
          const payload = { kind: obj.type ?? obj.kind, type: obj.type ?? obj.kind, ...obj };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Closed by client
        }
      };

      // 1. Send recent buffered events
      const recent = broadcaster.getRecentEvents(filter, limit);
      for (const event of recent) {
        send({ ...event, _buffered: true });
      }

      // 2. Subscribe to live events
      const unsubscribe = broadcaster.subscribe((event) => {
        send(event);
      }, filter);

      // 3. Heartbeat interval to prevent proxy timeouts
      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: keepalive\n\n`));
        } catch {
          cleanup();
        }
      }, 15000);

      function cleanup() {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {}
      }

      if (request.signal) {
        request.signal.addEventListener("abort", cleanup);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
