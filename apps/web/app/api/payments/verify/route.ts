import { auth } from "@/auth";
import { prisma } from "@printartz/db";
import { fulfillOrder, verifyCheckoutSignature } from "@/lib/razorpay";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return Response.json({ ok: false, error: "Please sign in first." }, { status: 401 });

  const b = (await req.json().catch(() => ({}))) as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };
  if (!b.razorpay_order_id || !b.razorpay_payment_id || !b.razorpay_signature) {
    return Response.json({ ok: false, error: "Missing payment details." }, { status: 400 });
  }
  if (!verifyCheckoutSignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature)) {
    return Response.json({ ok: false, error: "Payment signature invalid." }, { status: 400 });
  }
  // The order must belong to the signed-in user.
  const owned = await prisma.paymentOrder.findFirst({
    where: { razorpayOrderId: b.razorpay_order_id, userId },
    select: { id: true },
  });
  if (!owned) return Response.json({ ok: false, error: "Order not found." }, { status: 404 });

  const order = await fulfillOrder(b.razorpay_order_id, b.razorpay_payment_id);
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { paidCredits: true } });
  return Response.json({ ok: true, kind: order?.kind, projectRequestId: order?.projectRequestId, paidCredits: user?.paidCredits ?? 0 });
}
