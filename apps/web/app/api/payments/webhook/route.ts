import { fulfillOrder, verifyWebhookSignature } from "@/lib/razorpay";

export const runtime = "nodejs";

// Safety net: if the browser closes after paying but before /verify runs,
// Razorpay's payment.captured webhook still credits the user. Idempotent.
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, sig)) return new Response("bad signature", { status: 400 });

  const evt = JSON.parse(raw) as {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
  };
  const p = evt.payload?.payment?.entity;
  if ((evt.event === "payment.captured" || evt.event === "order.paid") && p?.order_id && p.id) {
    await fulfillOrder(p.order_id, p.id);
  }
  return new Response("ok");
}
