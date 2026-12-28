"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { PROJECT_CATEGORIES, PAPER_SIZES, STYLES, DOWNLOAD_UNLOCK_PAISE, formatInr, type PaperSizeId } from "@printartz/shared";
import { renderPrintPdf, renderCutoutSheetPdf } from "@printartz/rendering";
import { trimWhitespace } from "@/lib/trim-image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { FeedbackForm } from "@/components/feedback-form";
import { Modal } from "@/components/ui/modal";
import { BuyCreditsModal } from "@/components/buy-credits-modal";
import { pay } from "@/lib/razorpay-client";

const MAX_FILES = 2;
const MAX_FEEDBACK_PROMPTS = 10; // stop auto-opening feedback after this many downloads

type Ref = { file: File; url: string };

export function CreateForm({ remaining: initialRemaining, unlimited = false }: { remaining: number; unlimited?: boolean }) {
  const router = useRouter();
  const [instruction, setInstruction] = useState("");
  const [category, setCategory] = useState("cutout");
  const [paperSize, setPaperSize] = useState("a4");
  const [style, setStyle] = useState("");
  const [paperColor, setPaperColor] = useState("");
  const [refs, setRefs] = useState<Ref[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(initialRemaining);
  const [refine, setRefine] = useState("");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [objectWidthCm, setObjectWidthCm] = useState("");
  const [tileMode, setTileMode] = useState(false);
  const [tileCount, setTileCount] = useState("6");
  const [buyOpen, setBuyOpen] = useState(false);
  // Print-ready downloads are unlocked per generation (one-off payment; Super Users are exempt).
  const [unlocked, setUnlocked] = useState(unlimited);

  useEffect(() => {
    if (unlimited) return setUnlocked(true);
    setUnlocked(false);
    if (!requestId) return;
    let alive = true;
    fetch(`/api/payments/status?requestId=${encodeURIComponent(requestId)}`)
      .then((r) => r.json())
      .then((j) => alive && setUnlocked(!!j.unlocked))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [requestId, unlimited]);

  /** Returns true if the download may proceed (already unlocked, or just paid for). */
  async function ensureUnlocked(): Promise<boolean> {
    if (unlimited || unlocked) return true;
    if (!requestId) return false;
    const r = await pay({ kind: "DOWNLOAD", requestId });
    if (r.ok) {
      setUnlocked(true);
      setError(null);
      return true;
    }
    if (!r.cancelled) setError(r.error);
    return false;
  }

  async function onDownloadPng() {
    if (!image || !(await ensureUnlocked())) return;
    const a = document.createElement("a");
    a.href = image;
    a.download = "printartz.png";
    a.click();
    maybePromptFeedback();
  }

  // Auto-open the feedback modal after a download, but only up to a lifetime cap
  // so we don't nag repeat users. A manual "Share feedback" button is always shown.
  function maybePromptFeedback() {
    try {
      const n = Number(localStorage.getItem("pa_fb_prompts") || "0");
      if (n < MAX_FEEDBACK_PROMPTS) {
        localStorage.setItem("pa_fb_prompts", String(n + 1));
        setFeedbackOpen(true);
      }
    } catch {
      setFeedbackOpen(true);
    }
  }

  function addFiles(list: FileList | null) {
    if (!list) return;
    const incoming = Array.from(list).filter((f) => f.type.startsWith("image/"));
    setRefs((prev) => {
      const room = MAX_FILES - prev.length;
      const added = incoming.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) }));
      return [...prev, ...added];
    });
  }
  function removeRef(i: number) {
    setRefs((prev) => {
      URL.revokeObjectURL(prev[i].url);
      return prev.filter((_, k) => k !== i);
    });
  }

  async function runGenerate(instructionText: string, referenceFiles: File[]) {
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("instruction", instructionText);
      fd.set("category", category);
      fd.set("paperSize", paperSize);
      if (style) fd.set("style", style);
      if (paperColor) fd.set("paperColor", paperColor);
      fd.set("single", tileMode ? "true" : "false");
      referenceFiles.slice(0, MAX_FILES).forEach((f) => fd.append("images", f));

      const res = await fetch("/api/generate", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Generation failed.");
        if (typeof data.remaining === "number") setRemaining(data.remaining);
        return false;
      }
      setImage(data.image);
      setSummary(data.summary ?? null);
      setRemaining(data.remaining);
      setRequestId(data.requestId ?? null);
      router.refresh(); // update the header profile's generation count
      return true;
    } catch {
      setError("Network error — please try again.");
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setImage(null);
    setSummary(null);
    setRefine("");
    if (instruction.trim().length < 3) {
      setError("Please describe the project (at least a few words).");
      return;
    }
    await runGenerate(instruction, refs.map((r) => r.file));
  }

  const [pdfBusy, setPdfBusy] = useState(false);
  async function onDownloadPdf() {
    if (!image || !(await ensureUnlocked())) return;
    setPdfBusy(true);
    try {
      // V2: trim the surrounding whitespace so the artwork places at an accurate size.
      const trimmed = await trimWhitespace(image);
      const widthCm = parseFloat(objectWidthCm);
      const objectWidthMm = Number.isFinite(widthCm) && widthCm > 0 ? widthCm * 10 : undefined;
      const pdf = await renderPrintPdf({
        imageBytes: trimmed.bytes,
        paperSizeId: paperSize as PaperSizeId,
        objectWidthMm,
      });
      const blob = new Blob([pdf as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `printartz-${paperSize}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      maybePromptFeedback();
    } finally {
      setPdfBusy(false);
    }
  }

  // V3: compose a cutout sheet — tile N copies of the (trimmed) object at an exact size.
  async function onDownloadSheet() {
    if (!image || !(await ensureUnlocked())) return;
    setPdfBusy(true);
    try {
      const trimmed = await trimWhitespace(image);
      const widthCm = parseFloat(objectWidthCm);
      const objectWidthMm = Number.isFinite(widthCm) && widthCm > 0 ? widthCm * 10 : 60;
      const count = Math.max(1, Math.min(200, parseInt(tileCount, 10) || 6));
      const pdf = await renderCutoutSheetPdf({
        imageBytes: trimmed.bytes,
        paperSizeId: paperSize as PaperSizeId,
        count,
        objectWidthMm,
      });
      const blob = new Blob([pdf as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `printartz-cutouts-${paperSize}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      maybePromptFeedback();
    } finally {
      setPdfBusy(false);
    }
  }

  async function onRefine() {
    if (!image || refine.trim().length < 2) return;
    // Feed the previous result back as the reference, plus the requested change.
    const prevBlob = await (await fetch(image)).blob();
    const prevFile = new File([prevBlob], "previous.png", { type: "image/png" });
    const combined =
      `${instruction}\n\nThis is a refinement of the attached previous result. ` +
      `Keep it largely the same but apply this change: ${refine.trim()}`;
    const ok = await runGenerate(combined, [prevFile]);
    if (ok) setRefine("");
  }

  return (
    <>
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Panel 1 — Form */}
      <form onSubmit={onSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="instruction">School instruction</Label>
          <Textarea
            id="instruction"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            className="min-h-32"
            placeholder="Paste the full school message here — the messier the better. e.g. 'For the Independence Day activity, make a tricolour kite with the Ashoka Chakra in the centre…'"
          />
        </div>

        {/* Reference images */}
        <div className="space-y-2">
          <Label htmlFor="images">
            Sample image(s) from school <span className="text-muted-foreground font-normal">— optional, up to {MAX_FILES}</span>
          </Label>
          <div className="flex flex-wrap items-center gap-3">
            {refs.map((r, i) => (
              <div key={r.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.url} alt="reference" className="h-20 w-20 rounded-lg border object-cover" />
                <button
                  type="button"
                  onClick={() => removeRef(i)}
                  className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-xs font-bold text-white shadow"
                  aria-label="Remove image"
                >
                  ×
                </button>
              </div>
            ))}
            {refs.length < MAX_FILES && (
              <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed text-center text-xs text-muted-foreground hover:bg-black/5 dark:hover:bg-white/5">
                <span className="text-lg">＋</span>
                Add image
                <input
                  id="images"
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
          </div>
          <p className="text-muted-foreground text-xs">
            If the school shared a sample picture, add it — we&apos;ll match it more closely.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <Select id="category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="paperSize">Paper size</Label>
            <Select id="paperSize" value={paperSize} onChange={(e) => setPaperSize(e.target.value)}>
              {Object.values(PAPER_SIZES).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.widthMm}&times;{p.heightMm} mm)
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="style">Style (optional)</Label>
            <Select id="style" value={style} onChange={(e) => setStyle(e.target.value)}>
              <option value="">No preference</option>
              {STYLES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="paperColor">Paper color (optional)</Label>
            <input
              id="paperColor"
              value={paperColor}
              onChange={(e) => setPaperColor(e.target.value)}
              placeholder="e.g. white, light blue"
              className="border-input flex h-9 w-full rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2 rounded-lg border bg-black/[0.02] p-3 text-sm dark:bg-white/[0.03]">
          <input
            type="checkbox"
            checked={tileMode}
            onChange={(e) => setTileMode(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-fuchsia-600"
          />
          <span>
            <span className="font-medium">Make a cutout sheet</span> — we&apos;ll draw one clean object and tile identical copies at an exact size (best for cutouts).
          </span>
        </label>

        <div className="flex items-center gap-4">
          <Button
            type="submit"
            size="lg"
            disabled={loading || (!unlimited && remaining <= 0)}
            className="bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white hover:from-fuchsia-500 hover:to-violet-500"
          >
            {loading ? "Generating… 🎨" : tileMode ? "Generate object ✨" : "Generate image ✨"}
          </Button>
          <span className="text-muted-foreground text-sm">
            {unlimited ? "Super User — unlimited generations ✨" : `${remaining} generation${remaining === 1 ? "" : "s"} left`}
          </span>
          {!unlimited && (
            <button type="button" onClick={() => setBuyOpen(true)} className="text-primary text-sm font-medium hover:underline">
              {remaining <= 0 ? "Buy more →" : "Buy credits"}
            </button>
          )}
        </div>

        {error && <p className="text-destructive text-sm">{error}</p>}
      </form>

      {/* Panel 2 — Preview image */}
      <Card className="min-h-80">
        <CardHeader>
          <CardTitle className="text-base">Preview</CardTitle>
        </CardHeader>
        <CardContent>
          {loading && (
            <div className="text-muted-foreground flex h-72 items-center justify-center px-4 text-center text-sm">
              Reading the instruction and drawing your sheet… this can take ~10–20 seconds.
            </div>
          )}
          {!loading && image && (
            <div className="space-y-3">
              {summary && (
                <p className="rounded-md bg-fuchsia-50 px-3 py-2 text-xs text-fuchsia-700 dark:bg-fuchsia-950/40 dark:text-fuchsia-300">
                  <span className="font-semibold">We drew:</span> {summary}
                </p>
              )}
              <Image
                src={image}
                alt="Generated project image"
                width={512}
                height={768}
                unoptimized
                className="w-full rounded-lg border"
              />
            </div>
          )}
          {!loading && !image && (
            <div className="text-muted-foreground flex h-72 items-center justify-center text-center text-sm">
              Your generated image will appear here.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Panel 3 — Download & tweak */}
      <Card className="min-h-80">
        <CardHeader>
          <CardTitle className="text-base">Download &amp; tweak</CardTitle>
        </CardHeader>
        <CardContent>
          {image ? (
            <div className="space-y-4">
              {tileMode ? (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Cutout sheet</Label>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <input
                        type="number"
                        min="1"
                        max="200"
                        value={tileCount}
                        onChange={(e) => setTileCount(e.target.value)}
                        className="border-input bg-background h-9 w-20 rounded-md border px-3 py-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      />
                      <span className="text-muted-foreground">copies,</span>
                      <input
                        type="number"
                        min="1"
                        step="0.5"
                        value={objectWidthCm}
                        onChange={(e) => setObjectWidthCm(e.target.value)}
                        placeholder="6"
                        className="border-input bg-background h-9 w-20 rounded-md border px-3 py-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      />
                      <span className="text-muted-foreground">cm each</span>
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Tiles identical copies at the exact size across {PAPER_SIZES[paperSize as PaperSizeId].label} pages (adds pages if needed), each with a cut border.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={onDownloadSheet}
                    disabled={pdfBusy}
                    className="w-full bg-gradient-to-r from-emerald-600 to-sky-600 text-white hover:from-emerald-500 hover:to-sky-500"
                  >
                    {pdfBusy ? "Preparing…" : `Download cutout sheet PDF${unlocked ? "" : ` — ${formatInr(DOWNLOAD_UNLOCK_PAISE)}`} ↓`}
                  </Button>
                  <div className="text-center">
                    <button type="button" onClick={onDownloadPng} className="text-muted-foreground text-sm hover:underline">
                      or download single PNG
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="objw" className="text-sm">Exact artwork width (optional)</Label>
                    <div className="flex items-center gap-2">
                      <input
                        id="objw"
                        type="number"
                        min="1"
                        step="0.5"
                        value={objectWidthCm}
                        onChange={(e) => setObjectWidthCm(e.target.value)}
                        placeholder="e.g. 6"
                        className="border-input bg-background flex h-9 w-24 rounded-md border px-3 py-1 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      />
                      <span className="text-muted-foreground text-sm">cm wide</span>
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Leave blank to fit the page. Set a width to print at an exact real-world size — we trim the surrounding whitespace so it&apos;s accurate.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={onDownloadPdf}
                    disabled={pdfBusy}
                    className="w-full bg-gradient-to-r from-emerald-600 to-sky-600 text-white hover:from-emerald-500 hover:to-sky-500"
                  >
                    {pdfBusy ? "Preparing…" : `Download PDF (${PAPER_SIZES[paperSize as PaperSizeId].label})${unlocked ? "" : ` — ${formatInr(DOWNLOAD_UNLOCK_PAISE)}`} ↓`}
                  </Button>
                  <div className="text-center">
                    <button type="button" onClick={onDownloadPng} className="text-muted-foreground text-sm hover:underline">
                      or download PNG preview
                    </button>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    The PDF page is exactly {PAPER_SIZES[paperSize as PaperSizeId].widthMm}×{PAPER_SIZES[paperSize as PaperSizeId].heightMm} mm. Print at 100% / actual size and check the 100 mm ruler.
                  </p>
                </>
              )}

              {/* Refine loop */}
              <div className="rounded-lg border bg-black/[0.02] p-3 dark:bg-white/[0.03]">
                <Label htmlFor="refine" className="text-sm">Not quite right? Ask for a change</Label>
                <div className="mt-2 flex flex-col gap-2">
                  <input
                    id="refine"
                    value={refine}
                    onChange={(e) => setRefine(e.target.value)}
                    disabled={loading || (!unlimited && remaining <= 0)}
                    placeholder="e.g. make the apples bigger, add 2 more"
                    className="border-input bg-background flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  />
                  <Button type="button" variant="outline" onClick={onRefine} disabled={loading || (!unlimited && remaining <= 0) || refine.trim().length < 2}>
                    Regenerate
                  </Button>
                </div>
                <p className="text-muted-foreground mt-2 text-xs">
                  Regenerates using this image as the reference. Uses one generation.
                </p>
              </div>

              {/* Manual feedback entry — always available */}
              <Button type="button" variant="outline" className="w-full" onClick={() => setFeedbackOpen(true)}>
                💬 Share feedback
              </Button>
            </div>
          ) : (
            <div className="text-muted-foreground flex h-72 items-center justify-center px-4 text-center text-sm">
              Generate an image to download, refine, and share feedback.
            </div>
          )}
        </CardContent>
      </Card>
    </div>

    {/* Feedback modal — auto-opens after a download (capped), or via the button */}
    <Modal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} title="Share your feedback">
      <FeedbackForm projectRequestId={requestId} promptSummary={summary} />
    </Modal>
    <BuyCreditsModal
        open={buyOpen}
        onClose={() => setBuyOpen(false)}
        onPurchased={(added) => {
          setRemaining((r) => r + added);
          setError(null);
          router.refresh();
        }}
      />
    </>
  );
}
