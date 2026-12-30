import { auth } from "@/auth";
import { prisma } from "@printartz/db";
import { CREDIT_PACKS, DOWNLOAD_UNLOCK_PAISE } from "@printartz/shared";
import { createRazorpayOrder } from "@/lib/razorpay";
import { rateLimit, tooMany } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return Response.json({ ok: false, error: "Please sign in first." }, { status: 401 });

  const rl = rateLimit(`pay:${userId}`, 12, 10 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfterSec, "payment attempts");

  const body = (await req.json().catch(() => ({}))) as { kind?: string; packId?: string; requestId?: string };

  let amount: number;
  let credits = 0;
  let projectRequestId: string | null = null;
  let kind: "CREDITS" | "DOWNLOAD";

  if (body.kind === "CREDITS") {
    const pack = CREDIT_PACKS.find((p) => p.id === body.packId);
    if (!pack) return Response.json({ ok: false, error: "Unknown pack." }, { status: 400 });
    kind = "CREDITS";
    amount = pack.amountPaise;
    credits = pack.credits;
  } else if (body.kind === "DOWNLOAD") {
    if (!body.requestId) return Response.json({ ok: false, error: "Missing requestId." }, { status: 400 });
    // The generation must belong to this user.
    const pr = await prisma.projectRequest.findFirst({
      where: { id: body.requestId, userId },
      select: { id: true },
    });
    if (!pr) return Response.json({ ok: false, error: "Project not found." }, { status: 404 });
    kind = "DOWNLOAD";
    amount = DOWNLOAD_UNLOCK_PAISE;
    projectRequestId = pr.id;
  } else {
    return Response.json({ ok: false, error: "Invalid payment kind." }, { status: 400 });
  }

  try {
    const { orderId, keyId } = await createRazorpayOrder(amount, `pa_${Date.now()}`, {
      userId,
      kind,
      ...(projectRequestId ? { projectRequestId } : {}),
    });
    await prisma.paymentOrder.create({
      data: { userId, razorpayOrderId: orderId, amount, kind, credits, projectRequestId },
    });
    return Response.json({ ok: true, orderId, keyId, amount, currency: "INR" });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "Could not start payment." }, { status: 502 });
  }
}
