"use client";

import { useState } from "react";
import { CREDIT_PACKS, formatInr } from "@printartz/shared";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { pay } from "@/lib/razorpay-client";

export function BuyCreditsModal({
  open,
  onClose,
  onPurchased,
}: {
  open: boolean;
  onClose: () => void;
  /** Called after a verified purchase with the credits added. */
  onPurchased: (creditsAdded: number) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function buy(packId: string, credits: number) {
    setBusy(packId);
    setError(null);
    const r = await pay({ kind: "CREDITS", packId });
    setBusy(null);
    if (r.ok) {
      onPurchased(credits);
      onClose();
    } else if (!r.cancelled) {
      setError(r.error);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Buy generations">
      <p className="text-muted-foreground text-sm">
        1 credit = 1 image generation. Credits never expire. Secure payment by Razorpay (UPI, cards, netbanking).
      </p>
      <div className="mt-4 space-y-3">
        {CREDIT_PACKS.map((p) => (
          <div key={p.id} className="bg-card flex items-center justify-between rounded-xl border p-4">
            <div>
              <p className="font-semibold">{p.label}</p>
              <p className="text-muted-foreground text-xs">about {formatInr(Math.round(p.amountPaise / p.credits))} each</p>
            </div>
            <Button onClick={() => buy(p.id, p.credits)} disabled={busy !== null}>
              {busy === p.id ? "Opening…" : `Pay ${formatInr(p.amountPaise)}`}
            </Button>
          </div>
        ))}
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </Modal>
  );
}
