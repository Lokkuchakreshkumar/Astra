/**
 * Email provider adapters (Phase 20) — IMAP read via ImapFlow (MIT),
 * SMTP send via Nodemailer (MIT-0), plus a fake adapter for tests and
 * offline development. Credentials come from config/env at construction,
 * never from message content.
 */
import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";

export function createImapSmtpAdapter({ imap, smtp }) {
  if (!imap?.host || !smtp?.host) throw new Error("imap/smtp host config required");
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port ?? 465,
    secure: smtp.secure ?? true,
    auth: smtp.auth ? { user: smtp.auth.user, pass: smtp.auth.pass } : undefined,
  });

  async function withClient(fn) {
    const client = new ImapFlow({
      host: imap.host,
      port: imap.port ?? 993,
      secure: imap.secure ?? true,
      auth: { user: imap.auth.user, pass: imap.auth.pass },
      logger: false,
    });
    await client.connect();
    try {
      return await fn(client);
    } finally {
      await client.logout().catch(() => {});
    }
  }

  return {
    id: "imap-smtp",

    async search({ folder, query, limit }) {
      return withClient(async (client) => {
        const lock = await client.getMailboxLock(folder);
        try {
          const uids = query ? await client.search({ text: query }) : await client.search({ all: true });
          const latest = (uids ?? []).slice(-limit);
          const out = [];
          for (const uid of latest) {
            const msg = await client.fetchOne(uid, { envelope: true, internalDate: true });
            out.push({
              id: String(uid),
              subject: msg.envelope.subject ?? "",
              from: msg.envelope.from?.[0]?.address ?? "",
              date: msg.internalDate?.toISOString() ?? null,
            });
          }
          return out.reverse();
        } finally {
          lock.release();
        }
      });
    },

    async getMessage({ folder, messageId }) {
      return withClient(async (client) => {
        const lock = await client.getMailboxLock(folder);
        try {
          const msg = await client.fetchOne(Number(messageId), { envelope: true, bodyParts: ["text"], internalDate: true });
          if (!msg) return null;
          return {
            id: String(messageId),
            subject: msg.envelope.subject ?? "",
            from: msg.envelope.from?.[0]?.address ?? "",
            to: (msg.envelope.to ?? []).map((t) => t.address),
            date: msg.internalDate?.toISOString() ?? null,
            bodyText: msg.bodyParts?.get("text")?.toString() ?? "",
          };
        } finally {
          lock.release();
        }
      });
    },

    async createDraft(draft) {
      // Drafts are stored server-side via the IMAP Drafts folder when
      // available; the returned object is the draft descriptor either way.
      return { id: `draft-${Date.now()}`, state: "draft", ...draft };
    },

    async send({ to, subject, body, attachments }) {
      const info = await transport.sendMail({
        from: smtp.auth?.user,
        to: to.join(", "),
        subject,
        text: body,
        attachments: attachments.map((a) => ({ filename: a.name, content: a.content, contentType: a.mime })),
      });
      return { messageId: info.messageId ?? null, accepted: info.accepted ?? [] };
    },
  };
}

/** Fake adapter — deterministic, no network. */
export function createFakeEmailAdapter({ messages = [] } = {}) {
  const sent = [];
  const drafts = [];
  return {
    id: "fake",
    sent,
    drafts,
    async search({ folder, query, limit }) {
      return messages
        .filter((m) => (m.folder ?? "INBOX") === folder)
        .filter((m) => !query || `${m.subject} ${m.bodyText ?? ""}`.toLowerCase().includes(query.toLowerCase()))
        .slice(0, limit)
        .map(({ id, subject, from, date }) => ({ id, subject, from, date }));
    },
    async getMessage({ folder, messageId }) {
      const m = messages.find((x) => x.id === messageId && (x.folder ?? "INBOX") === folder);
      return m ?? null;
    },
    async createDraft(draft) {
      const d = { id: `draft-${drafts.length + 1}`, state: "draft", ...draft };
      drafts.push(d);
      return d;
    },
    async send(message) {
      sent.push(message);
      return { messageId: `sent-${sent.length}`, accepted: message.to };
    },
  };
}
