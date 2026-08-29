"use client";

import {
  File,
  FileArchive,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Presentation,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";

const TEXT_EXTS = new Set([
  "txt", "md", "markdown", "csv", "tsv", "json", "xml", "html", "htm", "log",
  "yaml", "yml", "js", "jsx", "ts", "tsx", "py", "java", "c", "cpp", "h",
  "sh", "sql", "ini", "cfg", "css",
]);

export function fileExt(name = "") {
  const idx = name.lastIndexOf(".");
  return idx > 0 ? name.slice(idx + 1).toLowerCase() : "";
}

/** True when a file is genuinely decodable as text (never for zip-based
 * formats like xlsx/docx, even when small). */
export function isTextLike(name, mime) {
  const ext = fileExt(name);
  if (TEXT_EXTS.has(ext)) return true;
  return typeof mime === "string" && mime.startsWith("text/");
}

const KIND_META = {
  pdf: { icon: FileText, tile: "bg-red-500/10 text-red-600" },
  sheet: { icon: FileSpreadsheet, tile: "bg-emerald-500/10 text-emerald-600" },
  doc: { icon: FileText, tile: "bg-blue-500/10 text-blue-600" },
  slides: { icon: Presentation, tile: "bg-orange-500/10 text-orange-600" },
  image: { icon: FileImage, tile: "bg-violet-500/10 text-violet-600" },
  code: { icon: FileCode2, tile: "bg-slate-500/10 text-slate-600" },
  archive: { icon: FileArchive, tile: "bg-amber-500/10 text-amber-600" },
  file: { icon: File, tile: "bg-gray-500/10 text-gray-500" },
};

export function fileKind(name, mime) {
  const ext = fileExt(name);
  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (["xls", "xlsx", "csv", "tsv", "ods", "numbers"].includes(ext)) return "sheet";
  if (["doc", "docx", "rtf", "odt", "pages"].includes(ext)) return "doc";
  if (["ppt", "pptx", "odp", "key"].includes(ext)) return "slides";
  if (mime?.startsWith?.("image/") || ["png", "jpg", "jpeg", "gif", "bmp", "tiff", "svg", "webp"].includes(ext))
    return "image";
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return "archive";
  if (TEXT_EXTS.has(ext)) return "code";
  return "file";
}

export function formatSize(bytes) {
  if (bytes == null || Number.isNaN(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Attachment chip: type icon + filename + size. Used in the composer and in
 * message bubbles — file bytes are never rendered as message text.
 */
export function FileChip({ file, onRemove, className }) {
  const kind = fileKind(file.name, file.type);
  const { icon: Icon, tile } = KIND_META[kind];
  const thumb =
    kind === "image" && typeof file.content === "string" && file.content.startsWith("data:image");

  return (
    <span
      className={cn(
        "flex h-8 max-w-full items-center gap-2 rounded-xl border border-border/70 bg-[#f6f6f6] py-1 pl-1.5 pr-2 text-[11.5px] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
        className
      )}
      style={{ animation: "pop-in 180ms cubic-bezier(0.23, 1, 0.32, 1) both" }}
      title={file.name}
    >
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={file.content} alt="" className="size-6 rounded-lg object-cover" />
      ) : (
        <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-lg", tile)}>
          <Icon className="size-3.5" />
        </span>
      )}
      <span className="max-w-40 truncate font-medium">{file.name}</span>
      {file.size != null && (
        <span className="shrink-0 text-[10.5px] text-muted-foreground/70">{formatSize(file.size)}</span>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${file.name}`}
          onClick={onRemove}
          className="flex size-4.5 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-black/10 hover:text-foreground"
        >
          <X className="size-2.5" />
        </button>
      )}
    </span>
  );
}
