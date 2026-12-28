import { auth } from "@/auth";
import { prisma } from "@printartz/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Is the print-ready download unlocked for this generation? */
export async function GET(req: Request) {
  const session = await auth();
  const user = session?.user as { id?: string } | undefined;
  if (!user?.id) return Response.json({ ok: false, unlocked: false }, { status: 401 });
  const requestId = new URL(req.url).searchParams.get("requestId");
  if (!requestId) return Response.json({ ok: false, unlocked: false }, { status: 400 });

  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { role: true } });
  if (me?.role === "LEGEND") return Response.json({ ok: true, unlocked: true });
  const paid = await prisma.paymentOrder.findFirst({
    where: { userId: user.id, kind: "DOWNLOAD", projectRequestId: requestId, status: "PAID" },
    select: { id: true },
  });
  return Response.json({ ok: true, unlocked: !!paid });
}
