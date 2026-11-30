# Frontend

Analyst interface for AI Tool Discovery and Risk Classification. Scope and plan: [PRD.md](PRD.md) and [roadmap.md](roadmap.md).

Next.js (App Router) + TypeScript + Tailwind v4 + TanStack Query.

## Run locally

You need the backend running first. See [backend/README.md](../backend/README.md).

```bash
# Terminal 1: backend on http://127.0.0.1:8000
cd backend
source .venv/bin/activate
uvicorn app.main:create_app --factory

# Terminal 2: frontend on http://localhost:3000
cd frontend
npm install
npm run dev
```

If the backend is not running, every page shows a "Can't reach the analysis backend" banner with a **Try again** button.

### Configuration

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `BACKEND_URL` | `frontend/.env.local` (optional) | `http://127.0.0.1:8000` | Where the API bridge forwards requests. Server-only. |

The frontend needs no API keys. `TYPESAFE_API_KEY` and `GEMINI_API_KEY` belong to the backend only and must never be added here.

## How the browser talks to the backend

```
Browser  ->  /api/backend/<path>  (Next.js route handler, same origin)
         ->  BACKEND_URL/<path>   (FastAPI)
```

- [src/app/api/backend/[...path]/route.ts](src/app/api/backend/[...path]/route.ts) forwards only the FastAPI routes listed in PRD section 8. Anything else gets 404. It passes status codes and error bodies through unchanged and never caches. If FastAPI is unreachable it returns `502 {code: "backend_unavailable"}`.
- [src/lib/api/client.ts](src/lib/api/client.ts) is the only place that calls `fetch`. It turns every failure into an `ApiError` (`status`, `code`, `message`, `details`) and writes array filters as repeated keys (`run_ids=a&run_ids=b`).
- [src/app/providers.tsx](src/app/providers.tsx) sets up TanStack Query. Reads retry once on network errors but not on 4xx. Writes are never retried automatically, because uploads and reanalysis run analysis on the server.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build` | Production build (also type-checks) |
| `npm run typecheck` | TypeScript check only |
| `npm run lint` | ESLint |
| `npm run gen:api` | Regenerate `src/lib/api/schema.d.ts` from the running backend's `/openapi.json` |

Run `npm run gen:api` whenever the backend API changes, and commit the regenerated file.

## Design tokens

Defined in [src/app/globals.css](src/app/globals.css) and used as Tailwind classes (`bg-canvas`, `text-muted`, `border-line`, and so on). Red, amber and green (`risk-*`) are only for risk tiers and approval status, never for general UI.
