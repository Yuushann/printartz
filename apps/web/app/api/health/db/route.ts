// Keep-alive for the Supabase FREE tier, which auto-pauses after ~7 days with no
// activity. A scheduled GitHub Action (.github/workflows/keepalive.yml) hits this
// every few days; the trivial query below counts as activity. No OpenAI cost.
import { prisma } from "@printartz/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, db: "up", ts: new Date().toISOString() });
  } catch (e) {
    return Response.json(
      { ok: false, db: "down", error: e instanceof Error ? e.message : "unknown" },
      { status: 503 },
    );
  }
}
