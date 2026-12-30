import Link from "next/link";
import { auth } from "@/auth";
import { prisma } from "@printartz/db";
import { FREE_GENERATION_QUOTA } from "@printartz/shared";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ContactButton, HelpButton } from "@/components/info-modals";
import { ReviewsButton } from "@/components/reviews-modal";
import { NavMenu } from "@/components/nav-menu";
import { HomeLink } from "@/components/home-link";
import { ProfileMenu } from "@/components/profile-menu";

export async function SiteHeader() {
  const session = await auth();
  const user = session?.user;
  const userId = (user as { id?: string } | undefined)?.id;

  let used = 0;
  let unlimited = false;
  let credits = 0;
  if (userId) {
    const row = await prisma.user.findUnique({
      where: { id: userId },
      select: { freeGenerationsUsed: true, paidCredits: true, role: true },
    });
    used = row?.freeGenerationsUsed ?? 0;
    credits = row?.paidCredits ?? 0;
    unlimited = row?.role === "LEGEND";
  }

  return (
    <header className="bg-[var(--header)] sticky top-0 z-20 border-b border-border shadow-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
        {/* far-left: Home (hidden on the homepage itself) */}
        <div className="flex items-center">
          <HomeLink />
        </div>
        <div className="flex items-center gap-4">
          <NavMenu>
            <Link
              href="/gallery"
              className="text-muted-foreground text-sm font-medium hover:text-foreground"
            >
              Examples
            </Link>
            {user && (
              <Link href="/projects" className="text-muted-foreground text-sm font-medium hover:text-foreground">
                My projects
              </Link>
            )}
            <ContactButton />
            <HelpButton />
            <ReviewsButton />
          </NavMenu>
          <ThemeToggle />
          {user ? (
            <ProfileMenu
              name={user.name ?? null}
              email={user.email ?? null}
              image={user.image ?? null}
              used={used}
              quota={FREE_GENERATION_QUOTA}
              credits={credits}
              unlimited={unlimited}
            />
          ) : (
            <Link href="/login">
              <Button size="sm">Sign in</Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
