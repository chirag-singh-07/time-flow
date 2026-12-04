# TimeFlow Studio — System Architecture

## Overview

TimeFlow Studio is an automated countdown timer video generation, packaging, and YouTube publishing platform structured as a modular TypeScript monorepo.

## Workspace Separation

```
time-flow/
├── apps/
│   ├── web/              # Next.js App Router UI, Auth, REST & SSE APIs
│   └── worker/           # Standalone BullMQ worker process (render, thumb, metadata, upload, schedule)
├── packages/
│   ├── shared/           # Zod schemas, domain types, timer/resolution constants, AES-256-GCM crypto
│   ├── db/               # PostgreSQL + Prisma ORM schema, migrations, client singleton, seeding
│   └── renderer/         # Remotion compositions, frame-accurate clock math, hybrid FFmpeg pipeline
└── storage/              # Disk storage for rendered MP4s, thumbnails, custom audio, temp artifacts
```

## Core Design Principles

1. **Deterministic Frame-Based Timing**: Every timer frame computes remaining time strictly from `frameIndex / fps` against `durationSeconds`. No `setInterval()` is ever used during rendering.
2. **Hybrid Rendering Strategy (Phase 3)**: Simple/static digital countdowns can leverage FFmpeg filtergraphs or static frame caching, while rich animated themes (circular glow, flip clock, futuristic HUD, cinematic) render through Remotion + FFmpeg H.264/AAC encoding.
3. **Decoupled Job Pipeline**: HTTP endpoints enqueue work into PostgreSQL + BullMQ (Redis) and return immediately. Workers execute asynchronously and stream progress via Redis Pub/Sub -> SSE to the dashboard.
4. **Security at Rest**: Passwords use `bcryptjs`; sessions use signed HTTP-only JWT cookies (`jose`); YouTube OAuth tokens and optional AI API keys are encrypted at rest with AES-256-GCM.

## Development Phases

- **Phase 1 (Current)**: Monorepo architecture, PostgreSQL + Prisma schema, Auth, Dark SaaS Dashboard, 13-item Sidebar, DB-backed Overview, Timer Studio UI & saved configurations.
- **Phase 2**: Complete Timer Engine (all 10 styles, full customization, Web Audio preview, Design Template Library with 7 categories & user templates).
- **Phase 3**: Video Rendering Engine (Remotion + FFmpeg, 1080p/1440p/4K, 16:9/9:16/1:1, 24/30/60 FPS, progress tracking, disk checks, validation).
- **Phase 4**: Batch Video Generator (multi-config queue, CSV import, BullMQ concurrency, pause/cancel/retry).
- **Phase 5**: Automatic Thumbnail Generator (Playwright 1280×720) & AI Metadata Generator.
- **Phase 6**: YouTube Channel Integration (Google OAuth 2.0, encrypted token refresh, resumable uploads, quota/restriction status).
- **Phase 7**: Publishing Calendar & Automated Scheduler.
- **Phase 8**: Long-duration benchmarks, error recovery tests, security scan, production hardening.
