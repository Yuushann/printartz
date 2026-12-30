import type { ReactNode } from "react";
import { LEGAL } from "@printartz/shared";

/** Shared layout + typography for the legal pages. */
export function LegalDoc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="text-muted-foreground mt-1 text-sm">Last updated: {LEGAL.lastUpdated}</p>
      <div className="text-muted-foreground mt-8 space-y-4 text-sm leading-relaxed [&_a]:text-primary [&_a]:underline [&_h2]:text-foreground [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-foreground">
        {children}
      </div>
    </main>
  );
}
