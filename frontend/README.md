# Frontend

Analyst interface for AI Tool Discovery and Risk Classification. Scope and plan: [PRD.md](PRD.md) and [roadmap.md](roadmap.md).

Next.js (App Router) + TypeScript + Tailwind v4 + TanStack Query.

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
