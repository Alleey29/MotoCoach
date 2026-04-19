# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Artifacts

- **API Server** (`artifacts/api-server`) — shared Express API at `/api`.
- **Canvas** (`artifacts/mockup-sandbox`) — design/mockup sandbox at `/__mockup`.
- **HTML Website** (`artifacts/html-website`) — original MotoCoach (orange/dark theme) at `/`; main editable file is `artifacts/html-website/index.html`.
- **MotoCoach Clean** (`artifacts/motocoach-clean`) — redesigned MotoCoach (white/black/red minimalist) at `/clean/`; same logic as original, lives in `artifacts/motocoach-clean/index.html` (vanilla JS in a vite scaffold). History uses the same `mc_sessions` localStorage key.

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/html-website run dev` — run the HTML website locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
