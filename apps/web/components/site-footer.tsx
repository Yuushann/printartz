import Link from "next/link";
import { SITE } from "@printartz/shared";

const LINKS = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/refund", label: "Refund & Cancellation" },
  { href: "/contact", label: "Contact" },
];

export function SiteFooter() {
  return (
    <footer className="text-muted-foreground mt-16 border-t py-8 text-center text-sm">
      <nav className="mb-3 flex flex-wrap justify-center gap-x-5 gap-y-1">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="hover:text-foreground hover:underline">
            {l.label}
          </Link>
        ))}
      </nav>
      © {new Date().getFullYear()} {SITE.name} · {SITE.domain}
    </footer>
  );
}
