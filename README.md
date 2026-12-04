# TimeFlow Studio

**TimeFlow Studio** is an automated countdown timer video generation, packaging, and YouTube publishing platform built with Next.js (App Router), TypeScript, Prisma + PostgreSQL, BullMQ + Redis, Remotion, FFmpeg, Playwright, and the YouTube Data API v3.

> **Create Timer -> Customize Design -> Render MP4 -> Generate 1280×720 Thumbnail -> Generate Metadata -> Upload to YouTube -> Schedule Publication**

---

## Architecture

TimeFlow Studio is organized as a modular npm workspaces monorepo separating the frontend/API, background workers, database ORM, shared domain logic, and deterministic rendering engine:

```text
time-flow/
├── apps/
│   ├── web/              # Next.js 16 (App Router) UI, Auth, REST & SSE APIs
│   └── worker/           # Standalone BullMQ (+ DB fallback) background workers
├── packages/
│   ├── shared/           # Deterministic timer math, Zod schemas, CSV parser, AES-256-GCM, YouTube API
│   ├── db/               # PostgreSQL Prisma ORM schema, migrations, client singleton, seeding
│   └── renderer/         # Remotion React compositions + FFmpeg fast-path hybrid MP4 renderer
├── scripts/              # Env setup and live E2E smoke tests per phase
├── docs/                 # System architecture documentation
└── storage/              # Local disk storage for MP4s, PNG thumbnails, audio assets, temp files
```

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Lucide Icons, React Hook Form, Zod
- **Backend & Database**: Node.js, Next.js API Routes, PostgreSQL (NeonDB / local), Prisma ORM v6, Redis + BullMQ (with automatic PostgreSQL queue fallback when local Redis is offline)
- **Video & Media Engine**:
  - **Remotion 4**: Frame-accurate React/SVG compositions (`CIRCULAR`, `FLIP_CLOCK`, `NEON`, `FUTURISTIC`, `ANALOG`, `CINEMATIC`)
  - **FFmpeg / FFprobe**: Fast-path deterministic H.264/AAC MP4 rendering for `DIGITAL`, `MINIMAL`, `PROGRESS_BAR`, and long-duration (up to 24h+) countdowns, plus output validation
  - **Playwright (`playwright-core`)**: 1280×720 HTML/CSS thumbnail screenshot capture
- **External Integrations**:
  - **YouTube Data API v3**: Google OAuth 2.0 (`AES-256-GCM` encrypted tokens at rest), chunked resumable MP4 upload protocol, custom thumbnail upload, quota & verification tracking
  - **Optional AI Metadata**: Configurable OpenAI (`gpt-4o-mini`) or Google Gemini (`gemini-2.0-flash`) API keys, plus deterministic SEO rule-based generation

---

## Prerequisites

- **Node.js** `>= 20` (tested on Node v24.15.0)
- **FFmpeg & FFprobe** on `PATH` (or configured via `FFMPEG_PATH` / `FFPROBE_PATH`)
- **PostgreSQL** (NeonDB / managed Postgres / Docker / `@prisma/dev` local server)
- **Redis** (optional in local dev via DB fallback; required for BullMQ production queues)
- **Chrome or Edge** (for Remotion rendering & Playwright thumbnail capture)

---

## Setup & Installation

1. **Install workspace dependencies**:

   ```bash
   npm install
   ```

2. **Configure environment variables**:

   Copy `.env.example` to `.env` (and sync to `packages/db/.env` and `apps/web/.env` via `node scripts/setup-env.mjs`):

   ```env
   DATABASE_URL="postgresql://..."
   REDIS_URL="redis://localhost:6379"
   AUTH_SECRET="<random-64-char-hex>"
   ENCRYPTION_KEY="<random-64-char-hex>"
   NEXT_PUBLIC_APP_URL="http://localhost:3000"
   STORAGE_ROOT="./storage"

   # Optional Google OAuth 2.0 (Required for YouTube integration)
   GOOGLE_CLIENT_ID=""
   GOOGLE_CLIENT_SECRET=""
   GOOGLE_REDIRECT_URI="http://localhost:3000/api/youtube/callback"
   ```

3. **Push Prisma schema & seed initial data**:

   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```

   Seeded studio login: `studio@timeflow.local` / `TimeFlow2026!`

4. **Start the Web App & Background Worker**:

   ```bash
   npm run dev:all
   ```

   - Web dashboard: `http://localhost:3000`
   - Or run individually: `npm run dev` (web) and `npm run dev:worker` (worker)

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js web application |
| `npm run dev:worker` | Start BullMQ / DB-fallback background worker |
| `npm run dev:all` | Start both web and worker concurrently |
| `npm run build` | Build all packages, generate Prisma client, build web & worker |
| `npm run typecheck` | Run `tsc --noEmit` across all 5 workspaces |
| `npm test` | Run unit tests across `shared`, `renderer`, and `web` |
| `npm run db:push` | Push Prisma schema to PostgreSQL |
| `npm run db:seed` | Seed system templates, settings, and starter configs |

---

## Security & Reliability

- Passwords hashed with `bcryptjs`; sessions stored in signed HTTP-only JWT cookies (`jose`).
- YouTube OAuth access/refresh tokens and optional OpenAI/Gemini API keys are encrypted at rest using `AES-256-GCM` and never exposed to client components.
- Long-running video renders and YouTube uploads execute exclusively in background workers (`apps/worker`), never inside HTTP requests, with live progress streamed to the UI via Server-Sent Events (SSE).
