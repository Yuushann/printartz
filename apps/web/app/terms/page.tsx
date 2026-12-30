import { CREDIT_PACKS, LEGAL, SITE } from "@printartz/shared";
import Link from "next/link";
import { LegalDoc } from "@/components/legal-doc";

export const metadata = { title: `Terms of Service — ${SITE.name}` };

export default function TermsPage() {
  return (
    <LegalDoc title="Terms of Service">
      <p>
        These Terms govern your use of {SITE.name} ({SITE.domain}), operated by {LEGAL.operatorName}, {LEGAL.operatorType}
        (&quot;we&quot;, &quot;us&quot;). By creating an account or using the site you agree to these Terms. If you do not agree, please
        do not use the service.
      </p>

      <h2>1. The service</h2>
      <p>
        {SITE.name} helps parents turn a school activity instruction into a printable image or sheet using AI image
        generation. You paste an instruction, preview a result, and can buy a print-ready PDF.
      </p>

      <h2>2. Eligibility and accounts</h2>
      <ul>
        <li>The service is for parents and guardians aged 18 or over. It is not directed at children, and children must not create accounts.</li>
        <li>You are responsible for the accuracy of your account details and for activity under your account. Keep your password secure.</li>
        <li>We may suspend or close accounts that break these Terms.</li>
      </ul>

      <h2>3. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>request unlawful, hateful, violent, sexual, or otherwise harmful content;</li>
        <li>request copyrighted characters, brand logos or real people&apos;s likenesses, or content you have no right to use;</li>
        <li>attempt to bypass limits, payments or safety checks, probe or overload the service, or use bots/scripts to generate at scale;</li>
        <li>upload images you do not have the right to use.</li>
      </ul>
      <p>We may refuse or remove requests and content that appear to violate these rules.</p>

      <h2>4. AI-generated content</h2>
      <ul>
        <li>Images are produced by AI and may contain errors, odd details or imperfect text. We do not guarantee that a result is accurate, error-free or matches your school&apos;s expectations exactly. Please review every result before printing or submitting it.</li>
        <li>Similar or identical images may be generated for other users.</li>
        <li>Physical sizes in the PDF are set precisely, but real-world printed size depends on your printer. Print at 100% / actual size and use the ruler on the page to check.</li>
      </ul>

      <h2>5. Your content and our licence</h2>
      <p>
        You keep any rights you have in the instructions and reference images you provide, and you confirm you have the
        right to use them. You grant us a limited licence to store and process them to run the service (including sending
        them to our AI and hosting providers as described in the <Link href="/privacy">Privacy Policy</Link>). Subject
        to applicable law and the rights of any third parties, you may use the images you generate for personal,
        educational and school-project purposes. You are responsible for how you use them.
      </p>

      <h2>6. Payments</h2>
      <ul>
        <li>Prices are shown in INR. Current packs: {CREDIT_PACKS.map((p) => p.label).join(", ")}; plus a per-image download unlock. Prices may change; the price shown at checkout applies.</li>
        <li>Payments are handled by Razorpay. We never see or store your card or bank details.</li>
        <li>Refunds are governed by our <Link href="/refund">Refund &amp; Cancellation Policy</Link>.</li>
      </ul>

      <h2>7. Availability</h2>
      <p>
        The service is provided on an &quot;as is&quot; and &quot;as available&quot; basis. We rely on third-party providers and may
        change, pause or discontinue features at any time. We do not guarantee uninterrupted or error-free operation.
      </p>

      <h2>8. Limitation of liability</h2>
      <p>
        To the extent permitted by law, we are not liable for indirect or consequential losses, or for loss arising
        from AI-generated content, printing results or missed school deadlines. Our total liability for any claim is
        limited to the amount you paid us for the service in the 3 months before the claim.
      </p>

      <h2>9. Intellectual property of the site</h2>
      <p>
        The {SITE.name} name, site design and code are ours or our licensors&apos;. Nothing in these Terms transfers them to you.
      </p>

      <h2>10. Changes</h2>
      <p>
        We may update these Terms. Material changes will be notified on the site; continued use after a change means you
        accept it.
      </p>

      <h2>11. Governing law and disputes</h2>
      <p>
        These Terms are governed by the laws of India. Subject to applicable law, the courts at {LEGAL.jurisdictionCity}, India
        have exclusive jurisdiction. Please contact us at <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a> first
        — we will try to resolve any issue informally.
      </p>

      <h2>12. Contact</h2>
      <p>
        {LEGAL.operatorName}, {LEGAL.address}. Email: <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.
      </p>
    </LegalDoc>
  );
}
