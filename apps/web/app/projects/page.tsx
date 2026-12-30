import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@printartz/db";
import { ProjectCard } from "@/components/project-card";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect("/login");

  const [me, projects] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.projectRequest.findMany({
      where: { userId, status: "GENERATED", jobs: { some: { assets: { some: { kind: "FINAL" } } } } },
      orderBy: { createdAt: "desc" },
      take: 60,
      select: { id: true, createdAt: true, instruction: true, paperSize: true, single: true },
    }),
  ]);
  const paid = await prisma.paymentOrder.findMany({
    where: { userId, kind: "DOWNLOAD", status: "PAID", projectRequestId: { in: projects.map((p) => p.id) } },
    select: { projectRequestId: true },
  });
  const unlocked = new Set(paid.map((p) => p.projectRequestId));
  const superUser = me?.role === "LEGEND";

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="text-3xl font-bold tracking-tight">My projects</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Everything you&apos;ve generated. Previews here are reduced quality — the downloaded PDF is full resolution.
      </p>

      {projects.length === 0 ? (
        <div className="bg-card mt-8 rounded-2xl border p-8 text-center">
          <p className="text-muted-foreground">No projects yet.</p>
          <Link href="/create" className="text-primary mt-3 inline-block font-semibold hover:underline">
            Start your first project →
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              id={p.id}
              title={p.instruction.replace(/\s+/g, " ").trim().slice(0, 90)}
              createdAt={p.createdAt.toISOString()}
              paperSize={p.paperSize}
              single={p.single}
              unlocked={superUser || unlocked.has(p.id)}
            />
          ))}
        </div>
      )}
    </main>
  );
}
