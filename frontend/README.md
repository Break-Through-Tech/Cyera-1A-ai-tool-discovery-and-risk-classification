# Frontend

Analyst interface for AI Tool Discovery and Risk Classification. Scope and plan: [PRD.md](PRD.md) and [roadmap.md](roadmap.md).

Next.js (App Router) + TypeScript + Tailwind v4 + TanStack Query.

## Required services

| Service | Needed for | Notes |
|---|---|---|
| FastAPI backend (`backend/`) | Everything | Default http://127.0.0.1:8000. Stores data in `backend/var`. |
| `TYPESAFE_API_KEY` in the repo-root `.env` | Analyzing uploads (AI determination) | Not needed to browse existing results or for the health check. |
| Internet access from the backend | Fetching vendor homepages during analysis | Without it, homepages fail to fetch and more applications stay unresolved. |
| Node.js 20 or newer | The frontend | `npm install` once. |

## Run locally

1. **Backend API key.** Create `.env` in the repo root (not in `frontend/`) with:

   ```
   TYPESAFE_API_KEY=your-key-here
   ```

   The backend reads this for AI analysis of uploads. It is git-ignored, and the frontend never reads it. The health check works without it.

2. **Start the backend** (terminal 1), on http://127.0.0.1:8000. First-time setup is in [backend/README.md](../backend/README.md).

   ```bash
   cd backend
   source .venv/bin/activate
   uvicorn app.main:create_app --factory
   ```

3. **Optional: point the frontend at a different backend.** Create `frontend/.env.local` with:

   ```
   BACKEND_URL=http://127.0.0.1:8000
   ```

   This is only needed if the backend is somewhere other than that default. The value is read on the server only. Never prefix it with `NEXT_PUBLIC_`, because that would put it in the browser bundle.

4. **Start the frontend** (terminal 2), on http://localhost:3000.

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

The nav shows **Backend connected** when everything is up. If the backend is stopped, it shows **Backend unavailable**, and each page shows a banner with a **Try again** button.

## Pages

| Page | What it answers |
|---|---|
| **Data** (`/data`) | Upload an activity CSV, see each dataset and its analysis runs, and reanalyze. |
| **Overview** (`/overview`) | What the analysis found: headline numbers, AI activity, risk and approval status, departments, categories and trend. Numbers link to the matching list. |
| **AI Inventory** (`/tools`) | Every application, how it was identified and whether it is AI. Each opens a detail page with the AI evidence, category method, similar tools and usage contexts. |
| **Risk** (`/risk`) | Usage contexts with their tier and flags. Each opens a context page that explains the tier: facts, reasons, missing facts and rule version. |
| **Events** (`/events`) | The uploaded events behind a context or application. Reached from those pages. |
| **Evidence panel** | The **Evidence** buttons open the stored source behind a finding: its role (for example vendor claim or model output), what it does and does not show, its version and the record itself. |

The dataset and date picker at the top of Overview, AI Inventory, Risk and Events is shared and lives in the URL, so any view can be bookmarked or shared.

## Demo script

This uses the synthetic fixture in the repo, so anyone gets the same results.

1. Start the backend and frontend as above. To start from an empty database without losing yours, run the backend with a different data folder: `APP_DATA_DIR=/tmp/cyera-demo uvicorn app.main:create_app --factory`.
2. **Data:** upload `data/synthetic_enterprise_activity/v1/activity.csv`. It takes about 10 seconds and reports 265 events analyzed. Uploading the same file again is recognized as a duplicate.
3. **Overview:** 2 known AI tools, 244 AI events, 21 events with unresolved AI status and 4 flagged usage contexts. Open "What counts" on any number to see the backend's definition.
4. Click **See flagged contexts**. The Risk page lists 4.
5. Open the High context **Playbooks in Sales**. It is High because the tool is unapproved and the vendor may train on customer data. Click **Evidence** next to the metadata row to see the synthetic policy record the rules used.
6. Click **See the 13 events**, then **Evidence** on one event to see the original uploaded row.
7. Click the application name in an event to open **Playbooks**. Open an evidence sentence or **Captured page** to see the vendor's homepage text the AI judge read, marked as an unverified vendor claim.
8. For an unresolved case, open **AI Inventory**, tick **Unresolved candidate** and open **Workbench**: its homepage was blocked, so AI status, category and risk are explained as unresolved or not applicable.

## Known limitations

- **Risk tiers come from a synthetic demo rubric** (`synthetic-demo-risk-v1`) and synthetic tool metadata. They are not real policy or a compliance decision, and "Lower" does not mean safe.
- **Governance passages** cannot be opened yet: the backend has no passage collection and answers 501, which the evidence panel explains.
- **The governance assistant** (Milestone 8) waits on backend contracts.
- **Results depend on the live web.** Vendor homepages are fetched during analysis, so reanalyzing later can give different evidence.
- **Charts use live backend counts.** The risk donut, department bars and time series include labels or accessible data tables. Counts retain the backend’s units and scope.
- **Large lists** page 50 rows at a time. The dataset picker shows the newest 200 datasets.
- **No login.** The app is for local use.

## How the browser talks to the backend

```
Browser  ->  /api/backend/<path>  (Next.js route handler, same origin)
         ->  BACKEND_URL/<path>   (FastAPI)
```

- [src/app/api/backend/[...path]/route.ts](src/app/api/backend/[...path]/route.ts) forwards only the FastAPI routes listed in PRD section 8. Anything else gets 404. It passes status codes and error bodies through unchanged and never caches. If FastAPI is unreachable it returns `502 {code: "backend_unavailable"}`.
- [src/lib/api/client.ts](src/lib/api/client.ts) is the only place that calls `fetch`. It turns every failure into an `ApiError` (`status`, `code`, `message`, `details`) and writes array filters as repeated keys (`run_ids=a&run_ids=b`).
- [src/app/providers.tsx](src/app/providers.tsx) sets up TanStack Query. Reads retry once on network errors but not on 4xx. Writes are never retried automatically, because uploads and reanalysis run analysis on the server. After an upload or reanalysis every findings view is refreshed. `POST /evidence/resolve` is read-only, so it is cached like a read.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build` | Production build (also type-checks) |
| `npm run typecheck` | TypeScript check only |
| `npm run lint` | ESLint |
| `npm run gen:api` | Regenerate `src/lib/api/schema.d.ts` from the running backend's `/openapi.json` |

Run `npm run gen:api` whenever the backend API changes, and commit the regenerated file.

## UI implementation

The interface follows the Cyera design package: Inter, a violet sidebar, white workspace, pink accents, and separate semantic risk colors. `AppShell` owns desktop collapse, modal mobile navigation, breadcrumbs and the contextual assistant panel. `PageHeader`, `Icon`, `EntityLabel`, `StatusBadge` and `TierChip` provide shared components. Overview charts and flagged findings use the existing query hooks; filters, run selection, upload validation and evidence resolution remain backend-connected.

`/assistant` and the contextual assistant panel are explicitly unavailable previews. Their investigation links work; no generated answers or invented analysis results are shown. The upload action replaces the prototype-only global export action.

## Design tokens

Defined in [src/app/globals.css](src/app/globals.css) and used as Tailwind classes (`bg-canvas`, `text-muted`, `border-line`, and so on). Red, amber and green (`risk-*`) are only for risk tiers and approval status, never for general UI.

## Brand typography

The shared `--font-sans` token in `src/app/globals.css` selects Haffer Uprights VF
for all interface text (navigation, headings, body text, tables, buttons, and
forms). Inter remains the fallback; dataset hashes retain their monospace style.

For local evaluation, the Haffer Collection variable trial supplies the upright,
proportional design at its default non-weight axes. It is a newer collection
trial, not the exact older commercial file named Haffer Uprights VF. Its weight
axis supports 100–1000; normal CSS font weights select the corresponding weight.

1. Obtain a trial from https://displaay.net/trials (typeface details:
   https://displaay.net/typeface/haffer). The preview trial was downloaded from
   https://befonts.com/haffer-font-family.html.
2. Place `HafferCollectionVF-TRIAL.ttf` in `public/fonts/local/`.
3. Set `CYERA_HAFFER_TRIAL=1` when building and running the local frontend.
   Restart/rebuild after changing the flag.

The trial files and their accompanying license are ignored by Git. Displaay
limits trials to internal evaluation, with no distribution or public-facing use:
https://displaay.net/help/licenses. Do not deploy the local trial directory.
Teammates obtain their own trial. Without the flag, no trial font is requested
and the UI uses Inter. For a shared/public deployment, obtain the appropriate
licensed Haffer webfont and replace the trial loader at the root layout; all
screens already use the shared typography token.
