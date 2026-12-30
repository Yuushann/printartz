import { auth } from "@/auth";
import { prisma } from "@printartz/db";
import {
  planRequest,
  generateImageFromPrompt,
  generateImageWithReferences,
  REJECTION_MESSAGE,
  type ReferenceImage,
  type Refinement,
} from "@printartz/ai";
import { projectRequestSchema, FREE_GENERATION_QUOTA } from "@printartz/shared";
import { isEmailConfigured } from "@/lib/email";
import { uploadFinal, downloadFinal } from "@/lib/storage";
import { makePreview } from "@/lib/image-server";
import { rateLimit, tooMany, tryAcquire, release } from "@/lib/rate-limit";

export const runtime = "nodejs";
// Vercel Hobby caps function duration ~60s; Pro allows more. Image generation
// (esp. with reference images) can approach this — revisit / move to a worker if it times out.
export const maxDuration = 60;

const MAX_FILES = 2;
const MAX_FILE_BYTES = 6 * 1024 * 1024; // 6 MB each

export async function POST(req: Request) {
  // 1. Auth gate.
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) {
    return Response.json({ ok: false, error: "Please sign in first." }, { status: 401 });
  }
  // Cost/abuse protection: max 8 generations per 10 min, one at a time per user.
  const rl = rateLimit(`gen:${userId}`, 8, 10 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfterSec, "generation requests");
  if (!tryAcquire(`gen:${userId}`)) {
    return Response.json({ ok: false, error: "Your previous image is still being generated — please wait for it to finish." }, { status: 429 });
  }
  try {
    return await generate(req, userId);
  } finally {
    release(`gen:${userId}`);
  }
}

async function generate(req: Request, userId: string): Promise<Response> {
  // 2. Parse multipart form (fields + optional reference images).
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ ok: false, error: "Invalid form data." }, { status: 400 });
  }
  const fields = {
    instruction: String(form.get("instruction") ?? ""),
    category: String(form.get("category") ?? ""),
    paperSize: String(form.get("paperSize") ?? ""),
    style: form.get("style") ? String(form.get("style")) : undefined,
    paperColor: form.get("paperColor") ? String(form.get("paperColor")) : undefined,
  };
  const single = String(form.get("single") ?? "") === "true";
  const parsed = projectRequestSchema.safeParse(fields);
  if (!parsed.success) {
    return Response.json(
      { ok: false, error: "Invalid request", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  // Collect up to 2 image files.
  const refs: ReferenceImage[] = [];
  for (const entry of form.getAll("images")) {
    if (refs.length >= MAX_FILES) break;
    if (typeof entry === "string") continue;
    const file = entry as File;
    if (!file.type.startsWith("image/")) continue;
    if (file.size > MAX_FILE_BYTES) {
      return Response.json({ ok: false, error: "Each image must be under 6 MB." }, { status: 413 });
    }
    refs.push({ data: await file.arrayBuffer(), mime: file.type });
  }

  // Refinement: reuse the stored FULL-RES original of a previous generation as the
  // reference (the browser only holds a reduced preview). Must belong to this user.
  const refineOf = String(form.get("refineOf") ?? "");
  const refineChange = String(form.get("refineChange") ?? "").trim();
  let refinement: Refinement | undefined;
  let prevStorageKey: string | undefined;
  if (refineOf && refineChange) {
    const prevReq = await prisma.projectRequest.findFirst({
      where: { id: refineOf, userId },
      select: { imagePrompt: true },
    });
    if (prevReq?.imagePrompt) refinement = { previousPrompt: prevReq.imagePrompt, change: refineChange };
    const prev = await prisma.generatedAsset.findFirst({
      where: { kind: "FINAL", job: { projectRequestId: refineOf, projectRequest: { userId } } },
      orderBy: { createdAt: "desc" },
      select: { storageKey: true },
    });
    prevStorageKey = prev?.storageKey;
  }

  // 3. Free-quota check.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { freeGenerationsUsed: true, paidCredits: true, emailVerified: true, passwordHash: true, role: true },
  });
  if (!user) return Response.json({ ok: false, error: "User not found." }, { status: 401 });
  const unlimited = user.role === "LEGEND";
  // Email/password accounts must verify their email (only enforced once email
  // sending is configured; OAuth accounts are already verified by the provider).
  if (isEmailConfigured() && user.passwordHash && !user.emailVerified) {
    return Response.json(
      { ok: false, error: "Please verify your email first — check your inbox for the verification link." },
      { status: 403 },
    );
  }
  const freeLeft = Math.max(0, FREE_GENERATION_QUOTA - user.freeGenerationsUsed);
  if (!unlimited && freeLeft + user.paidCredits <= 0) {
    return Response.json(
      { ok: false, error: "You're out of generations. Buy a credit pack to continue.", remaining: 0, needsCredits: true },
      { status: 402 },
    );
  }

  // 4. Guardrail + prompt planning. Rejections don't cost quota.
  let plan;
  try {
    plan = await planRequest(parsed.data, refinement);
  } catch (e) {
    return Response.json(
      { ok: false, error: e instanceof Error ? e.message : "Could not analyze request." },
      { status: 502 },
    );
  }
  if (!plan.allowed || !plan.imagePrompt) {
    await prisma.projectRequest.create({
      data: { userId, ...parsed.data, status: "REJECTED" },
    });
    return Response.json(
      { ok: false, rejected: true, error: plan.rejectionReason || REJECTION_MESSAGE },
      { status: 422 },
    );
  }

  // 5. Persist request + job.
  const projectRequest = await prisma.projectRequest.create({
    data: {
      userId,
      ...parsed.data,
      category: plan.category ?? parsed.data.category,
      imagePrompt: plan.imagePrompt ?? null,
      single,
      status: "GENERATING",
    },
  });
  const job = await prisma.generationJob.create({
    data: { projectRequestId: projectRequest.id, status: "RUNNING" },
  });

  // 6. Generate (with references if provided). Charge quota only on success.
  try {
    // Small tweaks reuse the previous full-res image as the reference; a full restyle
    // (e.g. line-art -> realistic colour) starts fresh, otherwise the old look sticks.
    if (refinement && prevStorageKey && plan.keepLayout !== false) {
      try {
        const buf = await downloadFinal(prevStorageKey);
        refs.unshift({ data: new Uint8Array(buf).buffer as ArrayBuffer, mime: "image/png" });
        refs.splice(MAX_FILES);
      } catch {
        /* fall back to text-only refinement */
      }
    }
    const image =
      refs.length > 0
        ? await generateImageWithReferences(plan.imagePrompt, refs, { textContent: plan.textContent || undefined, single, renderMode: plan.renderMode })
        : await generateImageFromPrompt(plan.imagePrompt, { textContent: plan.textContent || undefined, single, renderMode: plan.renderMode });

    // Keep the full-resolution original server-side; the browser gets a reduced preview.
    const original = Buffer.from(image.b64, "base64");
    const storageKey = `${userId}/${projectRequest.id}.png`;
    await uploadFinal(storageKey, original);
    const preview = await makePreview(original);

    const updatedUser = await prisma.$transaction(async (tx) => {
      await tx.generatedAsset.create({ data: { jobId: job.id, kind: "FINAL", storageKey } });
      await tx.generationJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED" } });
      await tx.projectRequest.update({ where: { id: projectRequest.id }, data: { status: "GENERATED" } });
      // Spend a free generation first, then a purchased credit. LEGEND is never charged.
      return tx.user.update({
        where: { id: userId },
        data: unlimited
          ? {}
          : freeLeft > 0
            ? { freeGenerationsUsed: { increment: 1 } }
            : { paidCredits: { decrement: 1 } },
        select: { freeGenerationsUsed: true, paidCredits: true },
      });
    });

    return Response.json({
      ok: true,
      requestId: projectRequest.id,
      image: `data:image/jpeg;base64,${preview.toString("base64")}`,
      summary: plan.summary || null,
      usedReferences: refs.length,
      unlimited,
      remaining: Math.max(0, FREE_GENERATION_QUOTA - updatedUser.freeGenerationsUsed) + updatedUser.paidCredits,
    });
  } catch (e) {
    await prisma.generationJob.update({
      where: { id: job.id },
      data: { status: "FAILED", error: e instanceof Error ? e.message : String(e) },
    });
    await prisma.projectRequest.update({ where: { id: projectRequest.id }, data: { status: "FAILED" } });
    return Response.json(
      { ok: false, error: e instanceof Error ? e.message : "Generation failed." },
      { status: 500 },
    );
  }
}
