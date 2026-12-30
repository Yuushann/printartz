import { auth } from "@/auth";
import { prisma } from "@printartz/db";
import { downloadFinal } from "@/lib/storage";
import { makePreview } from "@/lib/image-server";

export const runtime = "nodejs";

/** Reduced-quality preview of one of the signed-in user's own generations. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;

  const asset = await prisma.generatedAsset.findFirst({
    where: { kind: "FINAL", job: { projectRequestId: id, projectRequest: { userId } } },
    orderBy: { createdAt: "desc" },
    select: { storageKey: true },
  });
  if (!asset) return new Response("Not found", { status: 404 });
  try {
    const preview = await makePreview(await downloadFinal(asset.storageKey), 480);
    return new Response(new Uint8Array(preview), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" },
    });
  } catch {
    return new Response("Preview unavailable", { status: 502 });
  }
}
