# MediERP — Drug Store Management System

A full-stack pharmacy management web app (Marg ERP-style) for managing medicines, inventory, billing, and reports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/drugstore run dev` — run the frontend (port 21860)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite, wouter, TanStack Query, shadcn/ui, Tailwind CSS
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI contract (source of truth)
- `lib/db/src/schema/` — Drizzle table definitions (medicines, batches, bills, receipts)
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/drugstore/src/` — React frontend (pages, components, hooks)

## Product

- **Dashboard** — live stats (medicines, batches, today's sales, expiry alerts, low stock)
- **Medicine Master** — CRUD for medicines (name, company, category, HSN, GST%, price)
- **Batch Management** — add/track batches with expiry dates and stock status badges
- **Billing** — two-panel cart-based billing screen with GST calculation and receipt generation
- **Bills** — searchable bill list with item detail drawers
- **Reports** — Stock report, Expiry alert (30-day), Sales report with date filter

## Architecture decisions

- Bills use JSONB to store item snapshots — preserves historical MRP/quantity even if batches are later modified
- Stock deduction happens atomically at bill creation time
- GST is calculated at 12% standard pharma rate at bill level
- Batch `availableOnly` filter excludes zero-quantity and expired batches from billing screen

## Gotchas

- After any schema change in `lib/db/`, run `pnpm --filter @workspace/db run push` then `pnpm run typecheck:libs`
- After any `openapi.yaml` change, run `pnpm --filter @workspace/api-spec run codegen` before touching frontend code

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
