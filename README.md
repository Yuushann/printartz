# PrintArtZ

**Accurate, printable school-project images for parents — made in minutes.**
Paste the (usually messy) message the school sent, pick a paper size, and PrintArtZ
generates a clean, print-ready sheet — including exact-size cutout sheets.

🌐 **Live:** [printartz.co.in](https://printartz.co.in) · India-first · self-funded pet project

---

## What it does

- Parents paste a school instruction (WhatsApp/notice text) on **/create**.
- An LLM **guardrails** the request and **extracts a clean visual prompt** (ignoring physical
  craft steps like "attach a stick").
- The planner picks a **render mode** (realistic colour / cartoon colour / line art), so
  "paste pictures of X" yields realistic colour pictures, while named characters and brands
  are still rejected. Refinements ("make it bigger", "colourful & realistic") edit the previous prompt.
- An image model draws the artwork. The **full-resolution original is stored privately
  server-side**; the browser only receives a reduced 640px JPEG preview.
- After a one-off **₹9 download unlock** (or for `LEGEND` users) the **server** renders a
  **print-accurate PDF** at true paper size (A4/chart/half-chart) with a 100 mm calibration
  ruler, or a **cutout sheet** that tiles N copies at an exact cm size.
- **My projects** (`/projects`) lists your past generations with previews and download.
- **Legal pages** (`/terms`, `/privacy`, `/refund`, `/contact`) are linked from the footer; the
  operator details come from the `LEGAL` constant in `packages/shared` (fill in before Razorpay live KYC).
- **Abuse protection:** per-user in-memory rate limiting (`apps/web/lib/rate-limit.ts`) —
  `/api/generate` allows 8 requests per 10 min and one in-flight generation per user (also applied
  to `/api/download` and `/api/payments/create-order`). Resets on restart; move to Redis if we ever run several instances.
- Sign in with **Google** or **email + password** (with email verification). 5 free
  generations per user, then **credit packs** (₹49 / 10, ₹129 / 30) via Razorpay; `LEGEND`
  role = unlimited. 5-star feedback + a public reviews wall.

## Tech stack

| Layer | Choice |
|---|---|
| Language / UI | TypeScript · React 19 · Next.js 15 (App Router) |
| Styling | Tailwind v4 · shadcn-style components (dependency-free) |
| Database | PostgreSQL (Supabase) via **Prisma** (engine-free client + `@prisma/adapter-pg`) |
| Auth | Auth.js v5 (JWT sessions) — Google OAuth + Credentials (bcrypt) |
| AI | OpenAI — `gpt-5.4-mini` (planner/guardrail) + `gpt-image-2` (image, ~$0.04 at medium quality) |
| Rendering | `pdf-lib` (deterministic mm-accurate PDFs, built server-side) + `sharp` (preview + whitespace trim) |
| Storage | Supabase Storage — private `printartz-finals` bucket for full-res originals |
| Email | Resend (verification / transactional) |
| Payments | Razorpay (test mode; credit packs + per-download unlock; live mode needs KYC) |
| Hosting | Render (persistent Node server; auto-deploy from `develop`) |
| Queue | Upstash Redis (reserved for a future BullMQ worker; unused) |

## Repository map

It's a **pnpm monorepo**: one Next.js app + four shared packages.

```
printartz/
├─ apps/web/                      # the Next.js app (frontend + backend together)
│  ├─ app/
│  │  ├─ layout.tsx               # root shell: <html>, theme init, header, children
│  │  ├─ page.tsx                 # homepage
│  │  ├─ create/page.tsx          # /create (server): auth gate → <CreateForm/>
│  │  ├─ login/page.tsx           # sign in / create account (client)
│  │  ├─ gallery/page.tsx         # examples
│  │  ├─ projects/page.tsx        # "My projects": your past generations (preview + download)
│  │  ├─ terms/ privacy/ refund/ contact/   # legal pages (operator details from LEGAL in packages/shared)
│  │  ├─ verify/route.ts          # email verification link target
│  │  └─ api/
│  │     ├─ auth/[...nextauth]/route.ts   # Auth.js endpoints
│  │     ├─ generate/route.ts     # ⭐ the core: prompt → image (+ private storage, preview)
│  │     ├─ download/route.ts     # server-side PDF (auth + ownership + paid unlock)
│  │     ├─ projects/[id]/preview/route.ts  # owner-only reduced preview of a past project
│  │     ├─ payments/             # create-order, verify, webhook, status (Razorpay)
│  │     ├─ signup/route.ts       # email+password signup
│  │     ├─ feedback/route.ts     # save a review
│  │     ├─ reviews/route.ts      # list reviews / guest review
│  │     ├─ profile/route.ts      # rename
│  │     └─ health/
│  │        ├─ route.ts           # keep-warm ping (Render)
│  │        └─ db/route.ts        # SELECT 1 — keeps Supabase from pausing
│  ├─ auth.ts                     # NextAuth config (JWT, Google + password)
│  ├─ components/                 # create-form, site-header, modals, …
│  ├─ lib/                        # email, storage (Supabase REST), image-server (sharp),
│  │                              # razorpay (server), razorpay-client, rate-limit, utils
│  └─ next.config.ts              # transpilePackages, serverExternalPackages
├─ packages/
│  ├─ shared/    # constants + zod schema (paper sizes, categories, quota, CREDIT_PACKS)
│  ├─ db/        # Prisma schema + the engine-free client singleton
│  ├─ ai/        # OpenAI calls: planRequest (renderMode/keepLayout) + image generation
│  └─ rendering/ # pdf-lib: renderPrintPdf + renderCutoutSheetPdf
├─ .github/workflows/  # ci.yml + keepalive.yml (pings /api/health/db every 3 days)
├─ render.yaml   # Render Blueprint (build/start/branch/env)
└─ pnpm-workspace.yaml
```

> A full end-to-end code-flow walkthrough (push→deploy, request lifecycle, the generate
> flow with real data, the ORM path, and a "which file do I touch to change X" index) lives
> in **`docs/tutorial/`** → open `index.html` → the **Code walkthrough** and **Service setup** tabs.

## Getting started (local)

```bash
# prerequisites: Node >= 22.13, pnpm 11
pnpm install                 # installs deps + generates the Prisma client
cp .env.example .env.local   # then fill in real values (see docs/tutorial → Service setup)

pnpm db:push                 # sync the schema to your Supabase database
pnpm dev                     # http://localhost:3000
```

### Common scripts (run from the repo root)

| Script | What it does |
|---|---|
| `pnpm dev` | Next.js dev server (Turbopack) |
| `pnpm build` | production build |
| `pnpm start` | run the production build (`next start`) |
| `pnpm lint` / `pnpm typecheck` | lint / type-check the workspace |
| `pnpm db:push` | push `schema.prisma` to the database |
| `pnpm db:generate` | regenerate the Prisma client |
| `pnpm db:studio` | open Prisma Studio (browse data) |

### Environment variables

Copy `.env.example` → `.env.local` and fill in. Keys: Supabase (`DATABASE_URL`, `DIRECT_URL`),
OpenAI (`OPENAI_API_KEY`, `AI_TEXT_MODEL`, `AI_IMAGE_MODEL`, `AI_IMAGE_QUALITY`), Auth
(`AUTH_SECRET`, `NEXTAUTH_URL`, `AUTH_URL`, `GOOGLE_CLIENT_ID/SECRET`), Resend
(`EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM`), Upstash (`REDIS_URL`), Supabase Storage
(`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`), Razorpay (`RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`), and `NEXT_PUBLIC_APP_URL`. Models:
`AI_TEXT_MODEL=gpt-5.4-mini`, `AI_IMAGE_MODEL=gpt-image-2` (`gpt-image-1` was retired by OpenAI). **Never commit real secrets** — `.env.local` is git-ignored.
Where to get each value: **docs/tutorial → 🔧 Service setup**.

## Deployment

Hosted on **Render** (free tier, persistent Node server — no request timeout). The
`render.yaml` Blueprint sets build/start/branch/env; secret values are set in the Render
dashboard. Pushing to the deploy branch triggers an auto-deploy. An external UptimeRobot
monitor pings `/api/health` every 5 minutes to keep the free service warm.

**Supabase keep-alive:** the free database pauses after ~7 days idle and can only be restored
for ~90 days. `.github/workflows/keepalive.yml` hits `/api/health/db` (a trivial `SELECT 1`)
every 3 days (also runnable manually from the Actions tab).

### Payments (Razorpay, currently test mode)

- **Credit packs** — ₹49 / 10 generations, ₹129 / 30 (1 credit = 1 generation; the 5 free
  generations are used first).
- **Download unlock** — ₹9 per generation to get the print-ready PDF.
- Routes: `/api/payments/create-order`, `/verify` (HMAC signature check), `/webhook`
  (`payment.captured`, idempotent), `/status`. Webhook URL: `https://printartz.co.in/api/payments/webhook`.
- Test mode: international cards are rejected without KYC — pay with netbanking "Success" or
  UPI `success@razorpay`. Going live requires Razorpay KYC.

---

_Self-funded project; built to minimize cost (free tiers) with a capped OpenAI budget._
