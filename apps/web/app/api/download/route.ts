import { auth } from "@/auth";
import { prisma } from "@printartz/db";
import { PAPER_SIZES, type PaperSizeId } from "@printartz/shared";
import { renderPrintPdf, renderCutoutSheetPdf } from "@printartz/rendering";
import { downloadFinal } from "@/lib/storage";
import { trimWhitespace } from "@/lib/image-server";
import { rateLimit, tooMany } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Server-side print-ready PDF. The full-resolution original never reaches the
 * browser; this route only renders it after confirming the user owns the
 * generation AND has unlocked the download (or is a LEGEND super user).
 */
export async function POST(req: Request) {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return Response.json({ ok: false, error: "Please sign in first." }, { status: 401 });

  const rl = rateLimit(`dl:${userId}`, 30, 10 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfterSec, "downloads");

  const b = (await req.json().catch(() => ({}))) as {
    requestId?: string;
    mode?: "single" | "sheet";
    paperSize?: string;
    widthCm?: number;
    count?: number;
  };
  if (!b.requestId) return Response.json({ ok: false, error: "Missing requestId." }, { status: 400 });
  const paperSize = (b.paperSize ?? "a4") as PaperSizeId;
  if (!(paperSize in PAPER_SIZES)) return Response.json({ ok: false, error: "Unknown paper size." }, { status: 400 });

  const [me, request] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.projectRequest.findFirst({ where: { id: b.requestId, userId }, select: { id: true } }),
  ]);
  if (!request) return Response.json({ ok: false, error: "Project not found." }, { status: 404 });

  if (me?.role !== "LEGEND") {
    const paid = await prisma.paymentOrder.findFirst({
      where: { userId, kind: "DOWNLOAD", projectRequestId: request.id, status: "PAID" },
      select: { id: true },
    });
    if (!paid) return Response.json({ ok: false, error: "Download not unlocked yet.", needsPayment: true }, { status: 402 });
  }

  const asset = await prisma.generatedAsset.findFirst({
    where: { kind: "FINAL", job: { projectRequestId: request.id } },
    orderBy: { createdAt: "desc" },
    select: { storageKey: true },
  });
  if (!asset) return Response.json({ ok: false, error: "Original image not found." }, { status: 404 });

  try {
    const original = await downloadFinal(asset.storageKey);
    const trimmed = await trimWhitespace(original);
    const widthMm = Number.isFinite(b.widthCm) && (b.widthCm as number) > 0 ? (b.widthCm as number) * 10 : undefined;

    const pdf =
      b.mode === "sheet"
        ? await renderCutoutSheetPdf({
            imageBytes: trimmed,
            paperSizeId: paperSize,
            count: Math.max(1, Math.min(200, Math.floor(b.count ?? 6))),
            objectWidthMm: widthMm ?? 60,
          })
        : await renderPrintPdf({ imageBytes: trimmed, paperSizeId: paperSize, objectWidthMm: widthMm });

    const name = b.mode === "sheet" ? `printartz-cutouts-${paperSize}.pdf` : `printartz-${paperSize}.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "Could not build the PDF." }, { status: 500 });
  }
}
