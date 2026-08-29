/**
 * Email Capability (Phase 20) — secure read/draft/send with explicit
 * permission boundaries. The service layer is provider-agnostic:
 * adapters (IMAP/SMTP, fake) implement the transport; this module owns
 * scoping, approval binding, allowlists, and attachment safety.
 *
 * - Read and draft work without send permission (separate scopes).
 * - Send requires: `email:send` grant + recipient allowlist + an approval
 *   bound to the EXACT message payload (via the approvals service).
 * - Attachments are scanned (sensitive-data detector), size-capped, and
 *   type-allowlisted before use.
 * - Email content is untrusted: provenance email_content, injection-
 *   screened before it can influence the agent.
 */
import { payloadHashOf } from "../approvals/service.js";
import { screenContent } from "../security/context-firewall.js";

export class EmailError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const ATTACHMENT_LIMITS = {
  maxBytes: 10 * 1024 * 1024,
  allowedMimePrefixes: ["text/", "image/", "application/pdf"],
};

export function createEmailService({ adapter, approvals, detector, policy = {} }) {
  if (!adapter) throw new EmailError("EMAIL_CONFIG", "provider adapter is required");
  const config = {
    readableFolders: policy.readableFolders ?? ["INBOX"],
    sendAllowlist: policy.sendAllowlist ?? [], // recipient domains/addresses; empty = deny all
    maxAttachmentBytes: policy.maxAttachmentBytes ?? ATTACHMENT_LIMITS.maxBytes,
    ...policy,
  };

  function assertFolderScope(folder) {
    if (!config.readableFolders.includes(folder)) {
      throw new EmailError("EMAIL_FOLDER_FORBIDDEN", `folder ${folder} is outside the scoped mailbox`);
    }
  }

  function recipientAllowed(address) {
    const domain = String(address).split("@")[1]?.toLowerCase();
    return config.sendAllowlist.some((entry) => {
      const e = entry.toLowerCase();
      return e === String(address).toLowerCase() || (domain && e === domain);
    });
  }

  /** Validate + scan an attachment before it can be used. */
  function validateAttachment(att) {
    if (!att?.name) throw new EmailError("ATTACHMENT_INVALID", "attachment needs a name");
    const size = att.content ? Buffer.byteLength(att.content) : 0;
    if (size > config.maxAttachmentBytes) {
      throw new EmailError("ATTACHMENT_TOO_LARGE", `attachment exceeds ${config.maxAttachmentBytes} bytes`);
    }
    const mime = att.mime ?? "application/octet-stream";
    if (!ATTACHMENT_LIMITS.allowedMimePrefixes.some((p) => mime.startsWith(p))) {
      throw new EmailError("ATTACHMENT_TYPE_BLOCKED", `attachment type ${mime} is not allowed`);
    }
    const findings = detector && typeof att.content === "string" ? detector.scan(att.content) : [];
    return { name: att.name, mime, size, sensitiveFindings: findings.map((f) => ({ type: f.type, severity: f.severity, fingerprint: f.fingerprint })) };
  }

  return {
    /** Scoped search/read. */
    async search({ folder = "INBOX", query = "", limit = 20 }) {
      assertFolderScope(folder);
      const messages = await adapter.search({ folder, query, limit });
      return messages.map((m) => ({ ...m, provenance: "email_content" }));
    },

    async read({ folder = "INBOX", messageId }) {
      assertFolderScope(folder);
      const message = await adapter.getMessage({ folder, messageId });
      if (!message) throw new EmailError("EMAIL_NOT_FOUND", "message not found");
      const screening = screenContent(`${message.subject ?? ""}\n${message.bodyText ?? ""}`);
      return { ...message, provenance: "email_content", injectionScreening: screening };
    },

    /** Drafts never send. */
    async draft({ to, subject, body, attachments = [], inReplyTo = null }) {
      const safeAttachments = attachments.map(validateAttachment);
      return adapter.createDraft({ to, subject, body, attachments: safeAttachments, inReplyTo });
    },

    /**
     * Send with full controls: recipient allowlist + approval bound to the
     * exact payload. Fail closed on anything missing.
     */
    async send({ workspaceId, taskId, actorId, to, subject, body, attachments = [], approvalId = null }) {
      const recipients = Array.isArray(to) ? to : [to];
      const blocked = recipients.filter((r) => !recipientAllowed(r));
      if (blocked.length) {
        throw new EmailError("EMAIL_RECIPIENT_BLOCKED", `recipients not on the send allowlist: ${blocked.join(", ")}`);
      }
      const safeAttachments = attachments.map(validateAttachment);
      if (safeAttachments.some((a) => a.sensitiveFindings.length)) {
        throw new EmailError("ATTACHMENT_SENSITIVE", "attachment contains sensitive data — redact before sending");
      }
      if (!approvals) throw new EmailError("EMAIL_APPROVAL_REQUIRED", "no approval service configured");
      const action = {
        kind: "email.send",
        tool: "email.send@1.0.0",
        args: { to: recipients, subject, body, attachments: safeAttachments.map(({ name, mime, size }) => ({ name, mime, size })) },
      };
      if (!approvalId) {
        // Create the approval request for a human and refuse to send now.
        const approval = await approvals.create({
          workspaceId,
          sessionId: taskId, // session approximation; callers pass task scope
          taskId,
          actorId,
          action,
          risk: "high",
          preview: `Send email to ${recipients.join(", ")} — ${subject}`,
        });
        const err = new EmailError("EMAIL_APPROVAL_REQUIRED", `send requires approval ${approval.id}`);
        err.approvalId = approval.id;
        throw err;
      }
      // Consume the approval — payload must match EXACTLY (TOCTOU binding).
      await approvals.consume({ workspaceId, approvalId, action });
      const result = await adapter.send({ to: recipients, subject, body, attachments: safeAttachments });
      return { ...result, approvalId, payloadHash: payloadHashOf(action) };
    },
  };
}
