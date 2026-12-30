"use client";

// Browser-side Razorpay Checkout helper. Loads checkout.js on demand, opens the
// modal for a server-created order, then asks the server to verify the signature.

type Intent =
  | { kind: "CREDITS"; packId: string }
  | { kind: "DOWNLOAD"; requestId: string };

interface RzpResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void; on(ev: string, cb: (r: unknown) => void): void };
  }
}

function loadScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export type PayResult = { ok: true; paidCredits: number } | { ok: false; error: string; cancelled?: boolean };

export async function pay(intent: Intent, prefill?: { name?: string; email?: string }): Promise<PayResult> {
  if (!(await loadScript())) return { ok: false, error: "Could not load the payment window. Check your connection." };

  const res = await fetch("/api/payments/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(intent),
  });
  const order = await res.json();
  if (!res.ok || !order.ok) return { ok: false, error: order.error ?? "Could not start payment." };

  return new Promise<PayResult>((resolve) => {
    // A failed attempt (e.g. unsupported card) does NOT end checkout: Razorpay keeps its
    // window open so the user can retry with another method. Only a verified success or
    // closing the window settles the promise.
    let sawFailure = false;
    const rzp = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: "PrintArtZ",
      description: intent.kind === "CREDITS" ? "Generation credits" : "Print-ready download",
      prefill,
      theme: { color: "#7c3aed" },
      handler: async (r: RzpResponse) => {
        const v = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(r),
        });
        const j = await v.json();
        resolve(v.ok && j.ok ? { ok: true, paidCredits: j.paidCredits ?? 0 } : { ok: false, error: j.error ?? "Payment could not be verified." });
      },
      modal: {
        ondismiss: () =>
          resolve(
            sawFailure
              ? { ok: false, error: "Payment failed. You were not charged — please try again." }
              : { ok: false, error: "Payment cancelled.", cancelled: true },
          ),
      },
    });
    rzp.on("payment.failed", () => {
      sawFailure = true;
    });
    rzp.open();
  });
}
