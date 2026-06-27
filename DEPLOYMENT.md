# Deployment Guide — GMERS GENERAL HOSPITAL MORBI (OPD System)

This guide is for the person deploying this app outside Replit (GitHub + Vercel).

> **Read this first.** This is **not** a static website. It has **three parts**
> that must all be running for the app to work:
>
> | Part | What it is | Where to host it |
> |------|-----------|------------------|
> | **Frontend** | The screens the user clicks (React + Vite) | **Vercel** |
> | **API server** | The backend that saves/reads data (Express) | **Render** or **Railway** (a Node host) |
> | **Database** | PostgreSQL where all data lives | **Neon** (or any Postgres) |
>
> Vercel can host the **frontend** and (optionally) the **database** via Vercel Postgres,
> but it does **not** comfortably run this long-lived Express server. Host the API
> on a Node-friendly platform (Render/Railway) and point the frontend at it.

This is a **pnpm monorepo** (multiple packages in one repository). All three
parts live in this single Git repository.

---

## Step 1 — Put the code on GitHub

The whole repository goes to GitHub (not a single file). Easiest path:

- In Replit, open the **Git** pane → connect your GitHub account → create a new
  repo and push. That mirrors this exact project to GitHub.

Or from a terminal with the repo cloned:

```bash
git remote add origin https://github.com/<your-account>/<your-repo>.git
git push -u origin main
```

---

## Step 2 — Create the database (Neon)

1. Create a free project at https://neon.tech (any Postgres provider works).
2. Copy the **connection string** (looks like
   `postgresql://user:password@host/dbname?sslmode=require`). This is your
   `DATABASE_URL`.
3. Load the database tables. From a machine with the repo cloned and
   `pnpm install` done, run with that connection string:

   ```bash
   DATABASE_URL="<your-neon-connection-string>" pnpm --filter @workspace/db run push
   ```

   This creates all tables (medicines, batches, bills, receipts).

---

## Step 3 — Deploy the API server (Render or Railway)

Create a new **Web Service** from the GitHub repo with these settings:

| Setting | Value |
|---------|-------|
| Root directory | repository root (leave default) |
| Runtime | Node 24 |
| Install command | `pnpm install` |
| Build command | `pnpm --filter @workspace/api-server run build` |
| Start command | `pnpm --filter @workspace/api-server run start` |

Environment variables for the API service:

| Variable | Value |
|----------|-------|
| `DATABASE_URL` | the Neon connection string from Step 2 |
| `PORT` | the port the host tells you to use (Render/Railway set this automatically) |
| `NODE_ENV` | `production` |

After it deploys, note the **public URL** of the API, e.g.
`https://gmers-api.onrender.com`. Test it: opening
`https://gmers-api.onrender.com/api/healthz` should return `ok`.

> CORS is already enabled in the server, so the Vercel frontend on a different
> domain can call this API without extra changes.

---

## Step 4 — Deploy the frontend (Vercel)

Create a new Vercel project from the GitHub repo with these settings:

| Setting | Value |
|---------|-------|
| Framework preset | Vite |
| Root directory | `artifacts/drugstore` |
| Build command | `pnpm --filter @workspace/drugstore run build` |
| Output directory | `dist/public` |
| Install command | `pnpm install` |

> Because this is a monorepo, when Vercel asks, enable **"Include files outside
> the root directory"** so it can install the shared workspace packages. Vercel
> auto-detects pnpm workspaces.

Environment variable for the Vercel project:

| Variable | Value |
|----------|-------|
| `VITE_API_URL` | the API public URL from Step 3, **without** a trailing `/api` — e.g. `https://gmers-api.onrender.com` |

This `VITE_API_URL` is what tells the screens where the backend lives. Without
it, the deployed site will load but will not be able to save or show any data.

Deploy. The Vercel URL is your live site.

---

## Environment variables summary

**API service (Render/Railway):**
- `DATABASE_URL` — Postgres connection string
- `PORT` — provided by the host
- `NODE_ENV` — `production`

**Frontend (Vercel):**
- `VITE_API_URL` — the API's public origin (no trailing `/api`)

---

## How the parts connect

```
 Browser ──► Vercel (frontend)
                │  calls VITE_API_URL + /api/...
                ▼
          Render/Railway (Express API)
                │  reads/writes via DATABASE_URL
                ▼
            Neon (PostgreSQL)
```

If the live site loads but shows no data or errors when saving, the cause is
almost always one of:
1. `VITE_API_URL` is wrong or missing on Vercel (rebuild after fixing it).
2. The API service is asleep or failed to start — check its logs.
3. `DATABASE_URL` is wrong, or Step 2 (`db push`) was never run.

---

## Notes

- This repo already runs perfectly on Replit when you press **Publish** — Replit
  runs all three parts together automatically. The setup above is only needed
  because you want it hosted on Vercel/GitHub instead.
- Node 24 is required (see `package.json`). Use Node 24 on every host.
- Free tiers on Render/Neon may "sleep" when idle; the first request after idle
  can take a few seconds to wake up.

---

## Keep it ALWAYS LIVE for FREE (so the app never stops)

Your Play Store app only **opens your live website**. If the website stops, the
app stops too. So the website must stay online 24/7. You can do this for **₹0 /
$0** using the free plans below.

> **Important:** The website is the engine. The Play Store app is just a key.
> No live website = the app shows a blank/error screen.

### The free stack (all have a free plan)

| Part | Free service | What it does |
|------|--------------|--------------|
| Database | **Neon** (neon.tech) | Stores all your data, free |
| API server | **Render** (render.com) free Web Service | Runs the backend, free |
| Frontend | **Vercel** (vercel.com) | Runs the screens, free + always on |
| Keep-awake | **UptimeRobot** (uptimerobot.com) | Pings the API so it never sleeps |

Follow **Step 1 → Step 4** above to set up Neon + Render + Vercel for free.
Then do the one extra step below.

### The one catch — and how to fix it for free

Render's **free** API server goes to **sleep** after about 15 minutes of no use.
A sleeping API means the first person who opens the app waits ~30–60 seconds, or
sees an error. To stop it sleeping, ping it automatically:

1. Create a free account at **https://uptimerobot.com**.
2. Click **+ Add New Monitor**.
3. Settings:
   - **Monitor Type:** HTTP(s)
   - **Friendly Name:** GMERS API
   - **URL:** your API health link, e.g. `https://gmers-api.onrender.com/api/healthz`
   - **Monitoring Interval:** every **5 minutes**
4. Save.

Now UptimeRobot "knocks on the door" every 5 minutes, so the API never falls
asleep and the app opens instantly — for free, forever.

> Vercel (frontend) and Neon (database) do **not** sleep on their free plans,
> so only the Render API needs the UptimeRobot ping.

### Quick checklist to stay always-live

- [ ] Neon database created and `db push` run once
- [ ] Render API deployed, `https://.../api/healthz` returns `ok`
- [ ] Vercel frontend deployed with the correct `VITE_API_URL`
- [ ] UptimeRobot pinging the API every 5 minutes
- [ ] (If using Play Store) the app points to the **Vercel** website link

Do these once and your website + Play Store app stay live 24/7 at no cost.
