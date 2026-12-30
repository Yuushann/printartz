import { CREDIT_PACKS, DOWNLOAD_UNLOCK_PAISE, FREE_GENERATION_QUOTA, LEGAL, SITE, formatInr } from "@printartz/shared";
import { LegalDoc } from "@/components/legal-doc";

export const metadata = { title: `Refund & Cancellation — ${SITE.name}` };

export default function RefundPage() {
  return (
    <LegalDoc title="Refund & Cancellation Policy">
      <p>
        {SITE.name} sells digital services only — nothing is shipped. Payments are processed in Indian Rupees (INR) by
        Razorpay.
      </p>

      <h2>What you can buy</h2>
      <ul>
        {CREDIT_PACKS.map((p) => (
          <li key={p.id}>
            <strong>{p.label}</strong> — {formatInr(p.amountPaise)} (1 credit = 1 image generation; credits don&apos;t
            expire).
          </li>
        ))}
        <li>
          <strong>Print-ready download unlock</strong> — {formatInr(DOWNLOAD_UNLOCK_PAISE)} per generated image
          (unlimited re-downloads of that image).
        </li>
        <li>
          Every account also gets {FREE_GENERATION_QUOTA} free generations, which have no cash value.
        </li>
      </ul>

      <h2>When we refund</h2>
      <p>You are entitled to a full refund (or to have the credit/unlock restored, at your choice) if:</p>
      <ul>
        <li>your payment was debited but the credits or download unlock were not applied to your account;</li>
        <li>you were charged more than once for the same purchase;</li>
        <li>a technical fault on our side prevents you from downloading a file you paid to unlock, and we cannot fix it within a reasonable time.</li>
      </ul>

      <h2>When we don&apos;t refund</h2>
      <ul>
        <li>Credits that have already been used to generate images.</li>
        <li>
          Dissatisfaction with how an AI-generated image looks. Because results are AI-generated, a result can differ
          from what you imagined. You can regenerate with a change (this uses a credit) and view a free preview before
          unlocking a download.
        </li>
        <li>Printing differences caused by your printer or print settings (always print at 100% / actual size).</li>
      </ul>

      <h2>Cancellation</h2>
      <p>
        There are no subscriptions or recurring charges, so there is nothing to cancel. Each purchase is a one-time
        payment.
      </p>

      <h2>How to request a refund</h2>
      <p>
        Email <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a> within 7 days of the payment with your
        registered email and the Razorpay payment ID. We review requests within 3 business days. Approved refunds are
        returned to the original payment method and typically reach your account within 5–7 business days, depending on
        your bank.
      </p>
      <p>
        Operator: {LEGAL.operatorName}, {LEGAL.address}.
      </p>
    </LegalDoc>
  );
}
