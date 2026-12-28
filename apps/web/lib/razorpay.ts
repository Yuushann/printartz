import crypto from "node:crypto";
import { prisma } from "@printartz/db";

const API = "https://api.razorpay.com/v1";

export function razorpayKeys() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || keyId.length < 12) return null;
  return { keyId, keySecret };
}

/** Create a Razorpay order (server-side; amount in paise). */
export async function createRazorpayOrder(amount: number, receipt: string, notes: Record<string, string>) {
  const keys = razorpayKeys();
  if (!keys) throw new Error("Payments are not configured yet.");
  const res = await fetch(`${API}/orders`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString("base64"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ amount, currency: "INR", receipt: receipt.slice(0, 40), notes }),
  });
  const json = (await res.json()) as { id?: string; error?: { description?: string } };
  if (!res.ok || !json.id) throw new Error(json.error?.description ?? `Razorpay error ${res.status}`);
  return { orderId: json.id, keyId: keys.keyId };
}

function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && ab.length > 0 && crypto.timingSafeEqual(ab, bb);
}

/** Checkout success signature: HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const keys = razorpayKeys();
  if (!keys) return false;
  const expected = crypto.createHmac("sha256", keys.keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || secret.length < 12) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}

/**
 * Mark an order PAID exactly once and grant credits. Safe to call repeatedly
 * (checkout verify + webhook may both fire) — the status guard makes it idempotent.
 */
export async function fulfillOrder(razorpayOrderId: string, razorpayPaymentId: string) {
  return prisma.$transaction(async (tx) => {
    const flipped = await tx.paymentOrder.updateMany({
      where: { razorpayOrderId, status: { not: "PAID" } },
      data: { status: "PAID", razorpayPaymentId },
    });
    const order = await tx.paymentOrder.findUnique({ where: { razorpayOrderId } });
    if (!order) return null;
    if (flipped.count === 1 && order.kind === "CREDITS" && order.credits > 0) {
      await tx.user.update({ where: { id: order.userId }, data: { paidCredits: { increment: order.credits } } });
    }
    return order;
  });
}
