"use client";

import { useState } from "react";
import { Download, Eye, EyeOff, FileText } from "lucide-react";
import { Card, linkButtonClass } from "../ui";

/** The notes as a PDF: shown right here and ready to download. */
export function PdfCard({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(true);
  const src = `/api/notes/${id}/pdf`;
  return (
    <Card padding="lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--tile-pink)] text-[var(--tile-fg)]">
            <FileText size={18} aria-hidden />
          </span>
          <div>
            <h2 className="text-h2">PDF</h2>
            <p className="text-small text-fg-2">Print it, or keep it on your phone.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setOpen((o) => !o)} className={linkButtonClass("secondary", "sm")}>
            {open ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
            {open ? "Hide preview" : "Show preview"}
          </button>
          <a href={src} download className={linkButtonClass("primary", "sm")}>
            <Download size={14} aria-hidden /> Download PDF
          </a>
        </div>
      </div>
      {open && (
        <div className="mt-4 overflow-hidden rounded-2xl border-2 border-border bg-sunken">
          <iframe src={`${src}?inline=1#toolbar=0&navpanes=0`} title={`${title} as a PDF`} className="block h-[34rem] w-full md:h-[44rem]" />
        </div>
      )}
    </Card>
  );
}
