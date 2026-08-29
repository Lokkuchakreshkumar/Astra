/**
 * Authorizer — the runtime's `authorize(invocation)` implementation.
 * Order of controls (all fail closed):
 *   1. Tool must exist in the registry (unknown tools never execute).
 *   2. Permission scopes: every manifest scope needs an active grant;
 *      a missing grant escalates to approval (never silently allowed).
 *   3. Policy Engine decides allow / deny / require_approval.
 *   4. require_approval → a live approved approval for the EXACT payload
 *      is consumed; otherwise the action waits (approvalWaitMs > 0) or is
 *      reported back as require_approval (runtime denies fail-closed).
 */
import { ulid } from "ulid";
import { payloadHashOf } from "../approvals/service.js";

/** Map tool namespaces to policy action kinds. */
export function actionKindFor(toolName, manifest) {
  const base = String(toolName).split("@")[0]; // strip version pin
  const ns = base.split(".")[0];
  const last = base.split(".").pop();
  if (ns === "fs" && last === "write") return "fs.write";
  if (ns === "fs" && (last === "delete" || last === "move")) return "fs.delete";
  if (ns === "code") return "code.exec";
  if (ns === "email" && last === "send") return "email.send";
  if (ns === "browser") return "browser.navigate";
  if (ns === "net" || manifest?.network === "open" || manifest?.network === "allowlist") return "net.egress";
  if (ns === "memory") return "memory.write";
  if (ns === "artifact") return "artifact.publish";
  return "tool.invoke";
}

export function createAuthorizer({
  registry,
  policyEngine,
  permissions,
  approvals,
  resolveContext = () => ({ actorId: "agent", roles: ["agent"], privacyClass: "internal", provenanceClasses: [] }),
  approvalWaitMs = 0,
  approvalPollMs = 1000,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  clock = () => new Date(),
}) {
  if (!registry) throw new Error("authorizer: registry is required");
  if (!policyEngine) throw new Error("authorizer: policyEngine is required");

  async function authorize(inv) {
    // 1. Tool existence (fail closed).
    let manifest;
    try {
      manifest = registry.resolve(inv.tool).manifest;
    } catch {
      return { decision: "deny", reason: `unknown tool: ${inv.tool}` };
    }

    const ctx = await resolveContext(inv);
    const action = {
      kind: actionKindFor(inv.tool, manifest),
      tool: inv.tool,
      args: inv.args ?? {},
    };

    // 2. Permission scopes (least privilege).
    if (permissions) {
      for (const scope of manifest.permissions) {
        const check = await permissions.isGranted({
          workspaceId: inv.workspaceId,
          actorId: ctx.actorId,
          scope,
          sessionId: inv.sessionId,
          taskId: inv.taskId,
        });
        if (!check.granted) {
          // Missing grant escalates to an approval request — never allowed.
          return escalateToApproval({ inv, manifest, ctx, action, missingScope: scope });
        }
      }
    }

    // 3. Policy Engine.
    const request = {
      id: ulid(),
      v: 1,
      actor: { id: ctx.actorId, roles: ctx.roles },
      workspaceId: inv.workspaceId,
      sessionId: inv.sessionId ?? null,
      taskId: inv.taskId ?? null,
      action: action.kind,
      tool: inv.tool,
      // Tool name included so legacy command patterns match as before.
      argsSummary: `${inv.tool} ${JSON.stringify(inv.args ?? {})}`.slice(0, 4000),
      risk: manifest.risk,
      context: {
        privacyClass: ctx.privacyClass,
        provenanceClasses: ctx.provenanceClasses ?? [],
        budgetExceeded: Boolean(ctx.budgetExceeded),
      },
    };
    const decision = policyEngine.evaluate(request);

    if (decision.decision === "deny") {
      return { decision: "deny", reason: decision.reason, decisionId: decision.id, rules: decision.rules };
    }
    if (decision.decision === "allow") {
      return {
        decision: "allow",
        decisionId: decision.id,
        rules: decision.rules,
        obligations: decision.obligations,
        timeoutMs: manifest.timeoutMs,
      };
    }
    return escalateToApproval({ inv, manifest, ctx, action, decision });
  }

  async function escalateToApproval({ inv, manifest, ctx, action, missingScope, decision }) {
    if (!approvals) {
      return { decision: "deny", reason: missingScope ? `missing permission grant: ${missingScope}` : "approval required but no approval service configured" };
    }
    const payloadHash = payloadHashOf(action);

    // Already-approved payload? Consume it (single use) and allow.
    const approved = await approvals.findApproved({
      workspaceId: inv.workspaceId,
      taskId: inv.taskId,
      payloadHash,
    });
    if (approved) {
      try {
        await approvals.consume({ workspaceId: inv.workspaceId, approvalId: approved.id, action });
        return {
          decision: "require_approval",
          approvalId: approved.id,
          decisionId: decision?.id ?? null,
          rules: decision?.rules ?? [],
          timeoutMs: manifest.timeoutMs,
        };
      } catch (err) {
        return { decision: "deny", reason: `approval invalid at execution: ${err.code ?? err.message}` };
      }
    }

    // Otherwise create (or reuse) a pending approval request for a human.
    const pending =
      (await approvals.findLive({ workspaceId: inv.workspaceId, taskId: inv.taskId, payloadHash })) ??
      (await approvals.create({
        workspaceId: inv.workspaceId,
        sessionId: inv.sessionId,
        taskId: inv.taskId,
        actorId: ctx.actorId,
        action,
        risk: manifest.risk,
        preview: previewFor(inv, missingScope, decision),
      }));

    if (approvalWaitMs > 0) {
      const deadline = clock().getTime() + approvalWaitMs;
      for (;;) {
        await sleep(approvalPollMs);
        const current = await approvals.get({ workspaceId: inv.workspaceId, approvalId: pending.id });
        if (!current) return { decision: "deny", reason: "approval request vanished" };
        if (current.state === "approved") {
          try {
            await approvals.consume({ workspaceId: inv.workspaceId, approvalId: current.id, action });
            return { decision: "require_approval", approvalId: current.id, decisionId: decision?.id ?? null, timeoutMs: manifest.timeoutMs };
          } catch (err) {
            return { decision: "deny", reason: `approval invalid at execution: ${err.code ?? err.message}` };
          }
        }
        if (current.state === "rejected") {
          return { decision: "deny", reason: `approval rejected${current.decisionReason ? `: ${current.decisionReason}` : ""}` };
        }
        if (current.state === "expired") return { decision: "deny", reason: "approval expired (fail closed)" };
        if (clock().getTime() > deadline) return { decision: "deny", reason: "approval wait timed out (fail closed)" };
      }
    }

    return {
      decision: "require_approval",
      pendingApprovalId: pending.id,
      decisionId: decision?.id ?? null,
      reason: missingScope ? `escalation: missing permission ${missingScope}` : "human approval required",
    };
  }

  return { authorize };
}

function previewFor(inv, missingScope, decision) {
  const parts = [`${inv.tool} ${JSON.stringify(inv.args ?? {})}`];
  if (missingScope) parts.push(`(missing permission: ${missingScope})`);
  if (decision?.reason) parts.push(`(policy: ${decision.reason})`);
  return parts.join(" ").slice(0, 4000);
}
