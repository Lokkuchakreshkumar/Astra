/**
 * Document Generator (Phase 22) — professional outputs from a structured
 * intermediate representation (IR) with provenance, safe templates, and
 * preview. Outputs: Markdown, HTML (escaped), DOCX, PDF.
 *
 * IR: { title, subtitle?, sections: [{ heading?, paragraphs?: string[],
 *        table?: { headers: [], rows: [[]] }, list?: string[] }] }
 * Every section may carry `sources: [{ chunkId?, documentId?, uri? }]` so
 * generated claims link back to evidence.
 */
import { z } from "zod";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType } from "docx";
import PDFDocument from "pdfkit";

export class GenerateError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const docIrSchema = z.strictObject({
  title: z.string().min(1).max(300),
  subtitle: z.string().max(500).optional(),
  sections: z
    .array(
      z.strictObject({
        heading: z.string().max(300).optional(),
        paragraphs: z.array(z.string().max(20_000)).max(200).optional(),
        list: z.array(z.string().max(2000)).max(500).optional(),
        table: z
          .strictObject({
            headers: z.array(z.string().max(300)).min(1),
            rows: z.array(z.array(z.union([z.string(), z.number()]))).max(5000),
          })
          .optional(),
        sources: z
          .array(
            z.strictObject({
              chunkId: z.string().max(40).optional(),
              documentId: z.string().max(40).optional(),
              uri: z.string().max(1000).optional(),
            })
          )
          .max(50)
          .optional(),
      })
    )
    .min(1)
    .max(500),
});

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Safe template fill: {{field}} placeholders from a string map. */
export function fillTemplate(template, values) {
  return String(template).replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (m, key) =>
    key in values ? String(values[key]) : m
  );
}

export function toMarkdown(ir) {
  const lines = [`# ${ir.title}`, ""];
  if (ir.subtitle) lines.push(`_${ir.subtitle}_`, "");
  for (const s of ir.sections) {
    if (s.heading) lines.push(`## ${s.heading}`, "");
    for (const p of s.paragraphs ?? []) lines.push(p, "");
    for (const item of s.list ?? []) lines.push(`- ${item}`);
    if (s.list?.length) lines.push("");
    if (s.table) {
      lines.push(`| ${s.table.headers.join(" | ")} |`);
      lines.push(`| ${s.table.headers.map(() => "---").join(" | ")} |`);
      for (const row of s.table.rows) lines.push(`| ${row.join(" | ")} |`);
      lines.push("");
    }
    if (s.sources?.length) {
      lines.push(
        `_Sources: ${s.sources.map((src) => src.chunkId ?? src.documentId ?? src.uri).join(", ")}_`,
        ""
      );
    }
  }
  return lines.join("\n");
}

export function toHtml(ir) {
  const parts = [
    "<!doctype html><html><head><meta charset=\"utf-8\">",
    `<title>${escapeHtml(ir.title)}</title></head><body>`,
    `<h1>${escapeHtml(ir.title)}</h1>`,
  ];
  if (ir.subtitle) parts.push(`<p><em>${escapeHtml(ir.subtitle)}</em></p>`);
  for (const s of ir.sections) {
    if (s.heading) parts.push(`<h2>${escapeHtml(s.heading)}</h2>`);
    for (const p of s.paragraphs ?? []) parts.push(`<p>${escapeHtml(p)}</p>`);
    if (s.list?.length) {
      parts.push("<ul>");
      for (const item of s.list) parts.push(`<li>${escapeHtml(item)}</li>`);
      parts.push("</ul>");
    }
    if (s.table) {
      parts.push("<table border=\"1\"><thead><tr>");
      for (const h of s.table.headers) parts.push(`<th>${escapeHtml(h)}</th>`);
      parts.push("</tr></thead><tbody>");
      for (const row of s.table.rows) {
        parts.push(`<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`);
      }
      parts.push("</tbody></table>");
    }
    if (s.sources?.length) {
      parts.push(`<p><small>Sources: ${escapeHtml(s.sources.map((src) => src.chunkId ?? src.documentId ?? src.uri).join(", "))}</small></p>`);
    }
  }
  parts.push("</body></html>");
  return parts.join("\n");
}

export async function toDocx(ir) {
  const children = [
    new Paragraph({ text: ir.title, heading: HeadingLevel.TITLE }),
  ];
  if (ir.subtitle) children.push(new Paragraph({ children: [new TextRun({ text: ir.subtitle, italics: true })] }));
  for (const s of ir.sections) {
    if (s.heading) children.push(new Paragraph({ text: s.heading, heading: HeadingLevel.HEADING_2 }));
    for (const p of s.paragraphs ?? []) children.push(new Paragraph({ text: p }));
    for (const item of s.list ?? []) children.push(new Paragraph({ text: item, bullet: { level: 0 } }));
    if (s.table) {
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({ children: s.table.headers.map((h) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: h, bold: true })] })] })) }),
            ...s.table.rows.map(
              (row) => new TableRow({ children: row.map((c) => new TableCell({ children: [new Paragraph({ text: String(c) })] })) })
            ),
          ],
        })
      );
    }
    if (s.sources?.length) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: `Sources: ${s.sources.map((src) => src.chunkId ?? src.documentId ?? src.uri).join(", ")}`, italics: true, size: 18 })],
        })
      );
    }
  }
  const doc = new Document({ sections: [{ children }] });
  return Packer.toBuffer(doc);
}

export function toPdf(ir) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.fontSize(22).text(ir.title);
    if (ir.subtitle) doc.moveDown(0.5).fontSize(12).text(ir.subtitle, { oblique: true });
    for (const s of ir.sections) {
      if (s.heading) doc.moveDown().fontSize(16).text(s.heading);
      for (const p of s.paragraphs ?? []) doc.moveDown(0.5).fontSize(11).text(p);
      for (const item of s.list ?? []) doc.fontSize(11).text(`• ${item}`, { indent: 16 });
      if (s.table) {
        doc.moveDown(0.5).fontSize(10);
        doc.text(s.table.headers.join("   |   "), { underline: true });
        for (const row of s.table.rows) doc.text(row.map(String).join("   |   "));
      }
      if (s.sources?.length) {
        doc.moveDown(0.5).fontSize(8).text(`Sources: ${s.sources.map((src) => src.chunkId ?? src.documentId ?? src.uri).join(", ")}`);
      }
    }
    doc.end();
  });
}

/** Generator facade: validate IR → render any supported format. */
export function createDocumentGenerator() {
  const formats = ["markdown", "html", "docx", "pdf"];
  return {
    formats,
    validate(ir) {
      const parsed = docIrSchema.safeParse(ir);
      if (!parsed.success) {
        throw new GenerateError(
          "DOC_IR_INVALID",
          "document IR failed validation: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
        );
      }
      return parsed.data;
    },
    /** Preview = markdown rendering (cheap, always available). */
    preview(ir) {
      return toMarkdown(this.validate(ir));
    },
    async generate(irInput, { format }) {
      const ir = this.validate(irInput);
      switch (format) {
        case "markdown": return { format, content: Buffer.from(toMarkdown(ir), "utf8"), mime: "text/markdown" };
        case "html": return { format, content: Buffer.from(toHtml(ir), "utf8"), mime: "text/html" };
        case "docx": return { format, content: await toDocx(ir), mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
        case "pdf": return { format, content: await toPdf(ir), mime: "application/pdf" };
        default: throw new GenerateError("DOC_FORMAT_UNSUPPORTED", `unknown format ${format}`);
      }
    },
  };
}
