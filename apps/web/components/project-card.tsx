"use client";

import { useState } from "react";
import { DOWNLOAD_UNLOCK_PAISE, PAPER_SIZES, formatInr } from "@printartz/shared";
import { Button } from "@/components/ui/button";
import { pay } from "@/lib/razorpay-client";

export function ProjectCard({
  id,
  title,
  createdAt,
  paperSize,
  single,
  unlocked: initiallyUnlocked,
}: {
  id: string;
  title: string;
  createdAt: string;
  paperSize: string;
  single: boolean;
  unlocked: boolean;
}) {
  const [unlocked, setUnlocked] = useState(initiallyUnlocked);
  const [paper, setPaper] = useState(paperSize);
  const [copies, setCopies] = useState("6");
  const [widthCm, setWidthCm] = useState("6");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onDownload() {
    setError(null);
    setBusy(true);
    try {
      if (!unlocked) {
        const r = await pay({ kind: "DOWNLOAD", requestId: id });
        if (!r.ok) {
          if (!r.cancelled) setError(r.error);
          return;
        }
        setUnlocked(true);
      }
      const w = parseFloat(widthCm);
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: id,
          mode: single ? "sheet" : "single",
          paperSize: paper,
          widthCm: single && Number.isFinite(w) && w > 0 ? w : undefined,
          count: single ? Math.max(1, Math.min(200, parseInt(copies, 10) || 6)) : undefined,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? "Could not prepare the download.");
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `printartz-${paper}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  const input = "border-input bg-background h-8 rounded-md border px-2 text-sm outline-none";
  return (
    <div className="bg-card flex flex-col overflow-hidden rounded-2xl border">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/projects/${id}/preview`} alt="" loading="lazy" className="aspect-[2/3] w-full bg-white object-contain" />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <p className="line-clamp-2 text-sm font-medium">{title}</p>
        <p className="text-muted-foreground text-xs">
          {new Date(createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
          {unlocked ? "✅ Unlocked" : `🔒 ${formatInr(DOWNLOAD_UNLOCK_PAISE)} to download`}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select value={paper} onChange={(e) => setPaper(e.target.value)} className={input}>
            {Object.values(PAPER_SIZES).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          {single && (
            <>
              <input type="number" min="1" value={copies} onChange={(e) => setCopies(e.target.value)} className={`${input} w-16`} aria-label="Copies" />
              <span className="text-muted-foreground">copies ×</span>
              <input type="number" min="1" step="0.5" value={widthCm} onChange={(e) => setWidthCm(e.target.value)} className={`${input} w-16`} aria-label="Width in cm" />
              <span className="text-muted-foreground">cm</span>
            </>
          )}
        </div>
        <Button onClick={onDownload} disabled={busy} className="mt-auto w-full">
          {busy ? "Working…" : unlocked ? "Download PDF ↓" : `Unlock & download — ${formatInr(DOWNLOAD_UNLOCK_PAISE)}`}
        </Button>
        {error && <p className="text-destructive text-xs">{error}</p>}
      </div>
    </div>
  );
}
