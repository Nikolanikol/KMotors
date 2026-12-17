# KMotors / K-Axis

> Full-stack e-commerce platform on `kmotors.shop`. Two catalogs under one roof: used Korean cars (Encar-sourced) and genuine Hyundai/Kia/Genesis OEM parts. Displayed brand is **K-Axis** (soft rebrand in progress — domain unchanged). Includes an in-house AI SEO pipeline, PayPal checkout, and a Telegram-driven ops workflow.

**Live site:** [kmotors.shop](https://kmotors.shop)

---

## Screenshots

![Screen 1](public/screenshots/screen1.png)
![Screen 2](public/screenshots/screen2.png)
![Screen 3](public/screenshots/screen3.png)
![Screen 4](public/screenshots/screen4.png)

---

## Features

- **Car catalog** — Encar-sourced used car listings with filters (brand, price, year, mileage), photo gallery, full spec sheet, VIN lookup, Korean license plate validation
- **Parts catalog** — genuine Hyundai/Kia/Genesis/SsangYong/Audi OEM parts (`/parts`), brand/category/subcategory facets, fitment lookup by vehicle model/generation (`/fitment/[brand]/[slug]`), cart + PayPal checkout
- **Customs calculator** — duty estimation for Russia and Uzbekistan based on engine volume, age, and price
- **Shipping cost optimizer** — bin-packing algorithm (`matryoshka.ts`) that groups EMS parcels into official Korea Post boxes to minimize billed weight, guaranteed never more expensive than per-item billing
- **AI SEO pipeline** (parts) — Search Console stats collector → LLM-drafted titles/descriptions/cross-refs → Telegram approval gate → publish + IndexNow ping (see below)
- **AI-generated blog** — Gemini-drafted posts + RSS auto-sync, both on VPS cron (`scripts/*-cron.sh`)
- **Multilingual** — Russian (default), English, Georgian, Arabic — `react-i18next`, geo/cookie/Accept-Language-based redirect in middleware. Korean is disabled (301 → `/en/*`)
- **Telegram integration** — lead and cart-request notifications, SEO digest + approval, webhook-driven admin actions
- **Admin panel** — password-protected route (`/admin`) for blog/content management
- **Analytics** — GA4, Yandex Metrika, Search Console; `/api/track` receives only browser `car_view` events (the server-side pageview counter in middleware was switched off on 2026-12-04)
- **SEO plumbing** — per-section sitemaps (main, catalog, parts, fitment, blog), `robots.ts`, IndexNow, security headers

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router, Turbopack) |
| UI | React 19, TypeScript |
| Styling | Tailwind CSS 4 + shadcn/ui + Radix UI |
| Database | Supabase (PostgreSQL), `@supabase/ssr` |
| Auth | Supabase Auth (storefront) + password-gate cookie (admin) |
| i18n | react-i18next (ru/en/ka/ar) |
| LLM | Gemini or Groq (Llama 3.3 70B) — provider-agnostic, one env var swap (`src/lib/llm.ts`) |
| Payments | none on site — parts cart (localStorage) → lead to a manager via Telegram; PayPal and `/checkout` removed 27.11.2026 |
| Email | Resend |
| Deployment | Coolify on VPS (push to `main` redeploys); schedules via Coolify Scheduled Tasks → `scripts/cron/run.mjs`, legacy jobs still in crontab |
| External APIs | Encar.com (cars), Search Console, Telegram Bot API |

---

## Getting Started

### Prerequisites

- Node.js 18+
- Supabase project ([supabase.com](https://supabase.com))

### Installation

```bash
git clone https://github.com/Nikolanikol/KMotors.git
cd KMotors
npm install
```

### Environment Variables

Create `.env.local` in the root directory:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Site
NEXT_PUBLIC_SITE_URL=https://www.kmotors.shop
NEXT_PUBLIC_NUMBER_PHONE=
NEXT_PUBLIC_EMAIL=

# Admin
ADMIN_PASSWORD=

# Telegram (order/checkout notifications, SEO gate, admin webhook)
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
TELEGRAM_WORK_CHAT_ID=
TELEGRAM_WEBHOOK_SECRET=

# Leads to the autopost-core CRM (Telegram bot, src/lib/tgbot/coreLeads.ts) — optional:
# without either value the bot silently sends nothing
AUTOPOST_LEADS_URL=       # https://post.dkmatrix.com/api/v1/leads
AUTOPOST_API_KEY=         # core API key (core: Settings → API keys)

# LLM (SEO generator + blog-generate) — pick one provider
LLM_PROVIDER=gemini            # or "groq"
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash  # optional
GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile  # optional

# SEO automation
SEO_CRON_SECRET=          # guards /api/seo/collect, /generate, /publish
SEO_THROTTLE_MS=4500      # optional, throttle between LLM calls
GSC_SA_JSON=              # Search Console service-account key (JSON)
GSC_SITE_URL=

# Analytics
YANDEX_METRIKA_TOKEN=
# GA4 vars — see src/lib/analytics/ga4.ts

# PayPal — код больше не читает (удалён 27.11.2026); переменные можно убрать из Coolify
# NEXT_PUBLIC_PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_API_BASE

# Email (Resend)
RESEND_API_KEY=
EMAIL_FROM=

# Pricing — cars (src/lib/carPricing.ts)
NEXT_PUBLIC_CAR_STORAGE_FEE_KRW=440000
                          # dealer parking fee in KRW, flat per car, folded into
                          # EVERY displayed price incl. the KRW headline figure.
                          # Code default is 440000, so a missing var still prices
                          # correctly — but set it in Coolify to change it there.
                          # FX for cars comes from KB Kookmin (src/lib/kbFx.ts),
                          # not from these vars.

# Pricing — parts (src/lib/pricing.ts)
NEXT_PUBLIC_PARTS_PAYMENT_BUFFER=1.06
                          # payment/conversion buffer multiplier
NEXT_PUBLIC_PARTS_FIXED_FEE_KRW=5000
                          # default flat fee for tiers that omit their own
NEXT_PUBLIC_PARTS_MARGIN_TIERS=5000:1.45:2000,10000:1.4:3000,30000:1.35:3500,100000:1.28:5000,999999999:1.22:8000
                          # "max_krw:multiplier[:flat_krw]" ascending; a product
                          # takes the first tier its price falls under

# Blog
PEXELS_API_KEY=           # stock images for AI-generated posts
POSTER_CRON_SECRET=       # guards /api/poster/run, /api/rss-sync, /api/blog-generate
                          # all three are fail-closed: no value => 401 for everyone
```

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

Other scripts: `npm run build`, `npm run start`, `npm run lint`, `npm run create-admin` (seed an admin user, `scripts/create-admin.ts`).

---

## Project Structure

```
src/
├── app/
│   ├── [lang]/            # ru/en/ka/ar routes: catalog, parts, fitment, blog,
│   │                      # account, cart, compare, favorites, auth...
│   ├── admin/             # password-protected admin panel
│   ├── api/                # REST endpoints — parts, blog, blog-generate, rss-sync,
│   │                        # seo/{collect,generate,publish}, telegram(-webhook),
│   │                        # exchange-rate, indexnow, track, admin(-auth)
│   ├── sitemap*.xml, sitemap-*/[page]/, robots.ts
│   └── parts/sections/     # parts catalog UI building blocks
├── components/             # UI components by feature
├── lib/                    # supabase clients, i18n, seo (generate/publish/telegram),
│                            # llm.ts (Gemini/Groq), gsc.ts, matryoshka.ts, analytics/*
├── utils/                  # customs calculator, currency rates, slugs, plate validation
├── locales/                # i18n translations (ru, en, ka, ar)
└── middleware.ts            # lang routing/redirects, legacy-URL 301/308s, admin guard,
                              # bot filtering
```

---

## SEO Automation Pipeline (parts catalog)

An unattended, human-gated content pipeline for parts pages, cron-triggered from the VPS and guarded by `SEO_CRON_SECRET`:

1. **Collect** (`/api/seo/collect`) — pulls Search Console impressions/CTR/position into `seo_page_stats`
2. **Generate** (`/api/seo/generate`) — picks parts with impressions but no improved copy yet, drafts `title`/`description`/body (RU+EN) and cross-reference numbers via the configured LLM, strict prompt rules (no invented specs, proper Russian automotive terminology, no transliteration), stores as `seo_suggestions` (`status: draft`)
3. **Telegram gate** — a digest of new drafts is sent for manual review; nothing reaches the storefront without approval
4. **Publish** (`/api/seo/publish`) — approved suggestions are written onto the live product row (matched by `part_number`) and pinged to **IndexNow**

## Customs Calculator

Calculates import duties based on vehicle age, engine displacement (cc), and price. Supports export markets: **Russia**, **Uzbekistan**.

---

## Deployment

Deployed on **Coolify on the VPS** — every push to `main` triggers a production redeploy.

Security headers live in `next.config.ts` (`vercel.json` and `netlify.toml` were removed). Schedules once
lived in `vercel.json` `crons`, but Vercel cron
is executed by Vercel and nothing else — on the VPS those entries were inert, and the
blog quietly stopped publishing (2 posts/month instead of ~10). **Do not put schedules
there.**

### Scheduled jobs

Schedules are moving to **Coolify → Application → Scheduled Tasks**, where the active
jobs and every run's output are visible in the UI instead of behind `crontab -l` over
ssh. One runner serves every job:

| field | value |
|---|---|
| Name | `carnect-lotte` |
| Command | `node ./scripts/cron/run.mjs carnect-lotte` |
| Frequency | `5 5,20 * * *` |

| Job | Runner arg | Endpoint | Method | Schedule | Guard | Runs from |
|---|---|---|---|---|---|---|
| Auction lots (carnect, per house) | `carnect-lotte` and others | `/api/carnect/sync?feed=…` | GET | see `run.mjs --list` | `x-poster-secret` | Coolify |
| Telegram car poster | `poster` | `/api/poster/run` | POST | `0 */2 * * *` | `x-poster-secret` | crontab |
| Blog article draft | `blog` | `/api/blog-generate` | POST | `0 10 */3 * *` | `x-poster-secret` | crontab |
| RSS news sync | `rss` | `/api/rss-sync` | GET | `0 9 * * *` | `x-poster-secret` | crontab |
| GSC stats collect | `seo-collect` | `/api/seo/collect` | POST | `35 4 * * *` | `x-seo-secret` | crontab |
| SEO drafts | `seo-generate` | `/api/seo/generate?limit=15` | POST | `0 5 * * *` | `x-seo-secret` | crontab |
| Saved-search digest | `subscriptions` | `/api/subscriptions/run` | GET | `0 11 * * *` | `x-poster-secret` | crontab |

`node scripts/cron/run.mjs --list` prints the same table from the runner itself.

A Coolify task runs **inside the application container**, which rules out the obvious
command shapes: `node:20-alpine` ships busybox and no `curl`, and global `fetch` would
abort at undici's 300 s `headersTimeout` while a ~6-minute crawl is still succeeding
server-side. The runner therefore speaks `node:http` to `127.0.0.1:$PORT` — no curl, no
timeout ceiling, and no DNS/TLS/Cloudflare in the path. The `COPY … /app/scripts/cron`
line in the `Dockerfile` is what puts it in the image; Next's standalone trace would not.

Exit codes: `0` success, `1` unreachable or non-2xx, `2` body contains `"ok":false`,
`3` non-zero `unknownSource`. Code `2` exists because these endpoints answer 200 both
when there was nothing to do and when the upstream returned nothing at all.

**Migrating a job:** add the Coolify task, wait for one green run, then remove the
crontab line. While both schedulers are live the job fires twice — harmless except for
the car poster, where per-vehicle dedup prevents a duplicate post but the posting rate
doubles until the daily cap. Remove that crontab line *before* the first Coolify run.

The Supabase backup (`/opt/backups/supabase/backup.sh`, `0 3 * * *`) stays in crontab:
it runs a script on the host, outside the repo and outside the app container.

#### While jobs remain in crontab

**The repo is not checked out on the VPS.** Production is built by Coolify into Docker;
`/var/www/kmotors/` does not exist. Every remaining crontab line is therefore a direct
`curl` to the endpoint — all the work happens inside the Next process:

```
0 9 * * * curl -fsS --max-time 300 -H "x-poster-secret: $SECRET" https://www.kmotors.shop/api/rss-sync >> /var/log/rss-sync.log 2>&1
```

The `scripts/*-cron.sh` wrappers are kept for local manual runs only. Do not paste the
crontab lines from their headers — they point at `/var/www/kmotors/scripts/`, cron logs
`not found` on every tick, and the job silently never runs.

The remaining SEO pipeline endpoints (`/api/seo/generate|publish`) are triggered
manually via the Telegram approval gate, not on a schedule.

---

## License

Private commercial project. All rights reserved.
