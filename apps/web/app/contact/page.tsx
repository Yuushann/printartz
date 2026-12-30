import { LEGAL, SITE } from "@printartz/shared";
import { LegalDoc } from "@/components/legal-doc";

export const metadata = { title: `Contact — ${SITE.name}` };

export default function ContactPage() {
  return (
    <LegalDoc title="Contact us">
      <p>Questions, payment problems or feedback? We&apos;re happy to help.</p>
      <h2>Support</h2>
      <p>
        Email: <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>
        <br />
        We aim to reply within 2 business days. For payment issues, please include the email you signed up with and the
        Razorpay payment ID (starts with <code>pay_</code>).
      </p>
      <h2>Operator</h2>
      <p>
        {SITE.name} ({SITE.domain}) is operated by {LEGAL.operatorName}, {LEGAL.operatorType}.
        <br />
        Address: {LEGAL.address}
        <br />
        Phone: {LEGAL.phone}
      </p>
      <h2>Grievance Officer</h2>
      <p>
        In line with the Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023, complaints
        about content or personal data can be sent to our Grievance Officer, {LEGAL.grievanceOfficer}, at{" "}
        <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>. We acknowledge complaints within 48 hours and
        aim to resolve them within 15 days.
      </p>
    </LegalDoc>
  );
}
