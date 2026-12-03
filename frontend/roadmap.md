# Frontend implementation roadmap

<<<<<<< HEAD
Updated November 25, 2026. Scope and contracts: [Frontend PRD](PRD.md).
=======
Updated December 1, 2026. Scope and contracts: [Frontend PRD](PRD.md).
>>>>>>> origin/frontend

Build on the `frontend` branch against the existing FastAPI backend. Start locally, use the owner's supplied pen.dev/HTML design, and review each completed milestone together before starting the next. This frontend roadmap supplements the repository's root `ROADMAP.md`.

## Current position

- [x] Review previous frontend planning chats and existing wireframe/IA work.
- [x] Bring local and remote `frontend` up to backend baseline `d271c83`.
- [x] Verify backend suite: 499 tests and 7 subtests passed; live test skipped.
- [x] Draft frontend PRD, integration map, and this roadmap.
<<<<<<< HEAD
- [x] Verify latest main/backend-finish ancestry and implementation; record separate risk-analysis work in [backend verification](backend-verification.md).
- [x] Apply the approved initial visual/accessibility refinements to supplied pen.dev/HTML artifacts.
- [ ] Complete structural design alignment: all-Batch/Batch navigation, headline metrics, supported filters, provenance and coverage states.
- [ ] Review the aligned design and PRD together.
- [ ] Implement frontend. No application code has been created yet.
=======
- [ ] Review PRD and incorporate design handoff.
- [x] Implement frontend. Milestones 1–7 are built and verified on stacked branches `frontend-shell` → `frontend-data` → `frontend-runs` → `frontend-overview` → `frontend-inventory` → `frontend-risk` → `frontend-evidence`. Milestone 8 is blocked on backend contracts and Milestone 9 is deferred.
>>>>>>> origin/frontend

## Working agreement

Each milestone follows: understand the user task → trace the relevant API/data flow → implement the complete slice → verify its failure states → demo and review together. Save a short record of decisions and screenshots for portfolio evidence. Do not begin every screen at once.

At review, explain what changed, where data originates, what the tests establish, what remains incomplete, and the proposed next milestone. Check boxes only for verified results. No fixed calendar dates are assumed.

## Milestone 0 — Design handoff and scope alignment

- [ ] Read the supplied pen.dev design and HTML; identify reusable assets, typography, colors, navigation, and intended viewport behavior.
- [ ] Map every screen and displayed metric to PRD requirements and actual backend fields.
- [ ] Identify visuals that imply unavailable capabilities; agree how to omit, label, or defer them.
- [ ] Confirm branding, themes, and whether HTML should guide or seed the React implementation.
- [ ] Agree the proposed stack and local single-analyst scope.

Deliverable: reviewed design-to-data map and revised PRD. Dependency: design handoff. Exit: the first upload/batch milestone has a concrete visual reference and no unresolved critical interaction decisions.

## Milestone 1 — Application foundation and backend connection

- [x] Scaffold Next.js, React, TypeScript, styling, package lock, and quality commands in `frontend/`.
- [x] Create design tokens and only the primitives needed by initial screens.
- [x] Build responsive navigation and page layout from the supplied design.
- [x] Configure server-only `BACKEND_URL` and an allowlisted same-origin API bridge.
- [x] Generate OpenAPI types; implement shared fetch/error handling and query serialization.
- [x] Add query provider, safe backend-unavailable state, and local setup instructions.

Backend connection: `GET /health`, `/openapi.json`; FastAPI remains the source of application data. Exit: local frontend reaches the actual backend, secrets remain server-side, and navigation/error handling works. Review the shell and explain browser → bridge → FastAPI before proceeding.

**Verified November 30, 2026:**

- `npm run typecheck`, `npm run lint` and `npm run build` pass.
- With the backend running, the nav shows "Backend connected". With it stopped, the bridge returns 502 `backend_unavailable` and the app shows "Backend unavailable" plus the banner. Checked in headless Chrome at 320px and 1280px.
- Nav at 320, 375, 639, 640 and 1280px: all four tabs visible, two rows under 640px, one row from 640px, no sideways scroll, and the keyboard focus outline is visible.
- Bridge (curl): allowed routes pass status codes and FastAPI error bodies through. Unlisted routes (`/openapi.json`, deprecated `/runs/{id}/assessments`, `POST /health`) return 404.
- Repo-root `.env` is git-ignored. No `NEXT_PUBLIC_` variables exist, and the browser bundle contains no backend URL or key names.

**Still incomplete:**

- Design source is the Figma file `bLfP7UAAqY5F6JGYAkcKoW`. The pen.dev/HTML handoff in Milestone 0 has not happened.
- No automated tests yet. Vitest and Playwright are not set up, so all checks above were manual or scripted one-offs.
- The milestone review together, explaining browser → bridge → FastAPI, is still pending.

## Milestone 2 — Complete upload and Batch workflow

- [x] Build paginated dataset directory and accessible CSV upload.
- [x] Add schema help, selected-file state, indeterminate upload/analysis state, and duplicate-submission prevention.
- [x] Render line/field validation errors and duplicate-upload outcomes.
- [x] Build Batch detail showing filename, event count, period, latest attempt, and latest successful Run.
- [x] Handle successful HTTP upload with failed analysis distinctly from failed ingestion.
- [x] Recover from connection loss without automatically repeating a write.

Backend connection: `GET/POST /batches`, `GET /batches/{batch_id}`. ML connection: creation triggers identity → website evidence → AI → category → contextual risk before responding. Exit: demonstrate valid, invalid, duplicate, and analysis-failed uploads plus reopening a Batch. This is the first complete product slice.

**Verified November 30, 2026** (headless Chrome; scratch backends unless noted):

- Real end-to-end on the local app: `data/synthetic_enterprise_activity/v1/activity.csv` (265 events) uploaded through the UI in 11.5s, 10s of it analysis. Result: 10 applications, 7 AI, High/Medium/Lower tiers. The AI judge ran (an observed tool outside the catalog was determined AI). Well under the bridge's 5-minute fetch limit.
- Invalid CSV: "rejected, no dataset created" with line/field reasons. Duplicate bytes: 200 and "already uploaded". No file: button disabled.
- Slow upload (fake backend, 4s): pending message, indeterminate bar and disabled button. Three rapid clicks sent one POST.
- Failed analysis (fake backend): "Upload saved, but analysis failed during AI determination". Directory shows "Analysis failed · Earlier results still available". Batch detail keeps the earlier successful run separate from the failed latest attempt.
- Batch detail: facts, latest attempt, latest successful analysis, history (newest first), "Dataset not found" for a bad ID, no sideways scroll at 375px.
- Multipart upload through the bridge works (open item from Milestone 1).

**Still incomplete:**

- None for this milestone. Run history paging and reanalysis were added in Milestone 3.

**Verified later, December 1, 2026** (a fake backend built from real response shapes, so no real data was touched):

- Directory paging with 45 datasets: page 1 shows 1–20 with Previous disabled, Next goes to 21–40, then 41–45 with Next disabled, and Previous returns to 21–40. Each page is in the URL.
- Connection loss mid-upload: the fake read the upload and dropped the connection. The page said "The connection dropped before a result came back. The upload may still have been processed. Check the list below before uploading again." Exactly one upload request reached the server even after a double click, and the dataset list was re-fetched.

## Milestone 3 — Run history and shared findings scope

- [x] Build Run history and explicit reanalysis action.
- [x] Display running/succeeded/failed outcomes, failure phase, versions, and timestamps.
- [x] Handle already-running conflicts and uncertain request outcomes.
- [x] Add Batch/Run selection and UTC date scope in URL state.
- [x] Preserve historical Run links and distinguish latest attempt from latest success.
- [x] Implement shared coverage, warning, no-data, and no-successful-results components.

Backend connection: `GET /batches/{id}/runs`, `POST /batches/{id}/runs`, `GET /runs/{id}`, scoped read envelopes. Exit: inspect two Runs without confusing their results, and retain an earlier successful result after a later failure.

**Verified November 30, 2026** (headless Chrome against scratch backends; the real local database was not used):

- Reanalysis: success becomes the new "Current" attempt. A failed reanalysis (fake backend) keeps the earlier successful attempt as Current. A 409 `run_in_progress` shows "An analysis is already running". Three rapid clicks sent one POST.
- History: 10 attempts per page with Newer and Older via `?history=`. Tested with 12 attempts, including a past-the-end page. Each successful attempt links to `/overview?run_ids=<run>`.
- Scope bar on Overview, AI Inventory and Risk: dataset checklist, UTC date range (inclusive days become an exclusive `end`), pinned-run chips, and Reset. The scope is kept in the URL and carried between findings tabs. A pin from a deselected dataset is dropped to avoid a 422. Date helpers pass 11 unit checks.
- Coverage on Overview from `GET /overview` `scope`: which attempt each dataset used ("latest successful" or "pinned"), newest attempt status, time window, observed range and backend warnings (including a real `exact_event_overlap`).
- States: no datasets, no successful runs, and scope errors 404 (`batch_not_found`, `run_not_found`), 409 (`run_not_succeeded`) and 422 (`outside_selected_batches`, `multiple_runs_for_batch`, `not_after_start`). Each has plain text and a way to clear the selection.
- Exit checks: default (attempt #12) and pinned (attempt #1) views are labelled differently and cached separately. An earlier success stays selected after a newer failure (fake backend coverage plus the Milestone 2 dataset page).

**Still incomplete:**

- None for this milestone. Metrics per run arrived in Milestone 4, and the coverage components are reused by AI Inventory, Risk and Events.

**Verified later, December 1, 2026** (the same fake backend):

- Running status, observed live: a dataset whose analysis was running (started elsewhere, for example in another tab) showed "Analyzing" with Reanalyze disabled and "An analysis of this dataset is already running." The dataset list and page now re-check every 3 seconds only while a run is running. At 11 seconds the page switched to "Analyzed" with Reanalyze enabled, without a reload, and polling stopped (0 requests in the next 8 seconds). When a run finishes, run history, the directory and every findings view are refreshed.
- Connection loss mid-reanalysis: the page said "The connection dropped before a result came back. The analysis may still have run. The history below has been refreshed." Exactly one reanalysis request reached the server even after a double click.

## Milestone 4 — Overview connected to real findings

<<<<<<< HEAD
Include the all-Batch overview and dedicated Batch dashboard; use the four confirmed headline definitions in the PRD, with actual coverage and Run selections.

- [ ] Render backend headline metrics and count definitions.
- [ ] Add AI/risk distributions, department/category breakdowns, and unresolved-stage indicators.
- [ ] Add time trends while preserving uncovered/null buckets.
- [ ] Link relevant summaries to filtered application/context listings as those destinations land.
- [ ] Verify totals use full backend aggregations, not loaded table rows.
=======
- [x] Render backend headline metrics and count definitions.
- [x] Add AI/risk distributions, department/category breakdowns, and unresolved-stage indicators.
- [x] Add time trends while preserving uncovered/null buckets.
- [x] Link relevant summaries to filtered application/context listings as those destinations land. (Application links done in Milestone 5; context links follow in Milestone 6.)
- [x] Verify totals use full backend aggregations, not loaded table rows.
>>>>>>> origin/frontend

Backend connection: `GET /overview`. Exit: values agree with the API for the selected scope; filters, empty states, coverage warnings, keyboard use, and narrow layout behave correctly. No mock values in the connected product.

**Verified December 1, 2026** (headless Chrome on the real local app with the 265-event synthetic dataset unless noted):

- An automated cross-check read every number on the page and compared it with `GET /overview` for the same scope. All 10 sections matched in 3 scopes: default, a Sep 20–30 date window and a pinned run. That is 318 values with zero mismatches. Every number comes from backend aggregations, and the page computes no totals of its own except shares.
- Each metric names its unit (tools, events or usage contexts) and has a "What counts" disclosure with the backend's exact `count_definitions` text.
- Risk tiers and approval status use the red/amber/green tokens with text labels. The backend caveats are shown on the page ("Lower does not mean safe", "unknown is not unapproved"). Unresolved stages have no total, because they overlap.
- The per-dataset table has no total row, because observed tools are batch-scoped.
- Trend: 30 daily points. Uncovered buckets (scratch backend with two datasets weeks apart: 20 days with `null` counts) are drawn hatched and read "Not covered (no data)" in the table. Covered zero days show a baseline. A text summary and a "Show as a table" view carry the data for screen readers.
- Keyboard: all 29 tab stops on the page show a focus outline, including Chrome's calendar button inside the date inputs. Enter and Space toggle "What counts".
- No sideways page scroll at 320, 375, 768, 1024 or 1280px. Wide tables scroll inside their panel.
- Empty, coverage-warning and scope-error states come from the Milestone 3 components and were re-checked.

**Still incomplete:**

- Charts are plain accessible tables with CSS bars. A charting library such as Recharts can be chosen during the planned restyle.

## Milestone 5 — Application inventory and ML explanation

- [x] Build server-paginated application table, supported search, and shared/AI/identity filters.
- [x] Keep known Tools, observed Tools, and unresolved candidates visible and distinguishable.
- [x] Build Run-pinned details and preserve list filters on return.
- [x] Display candidate-level AI outcome, review flags, evidence sentences, and source.
- [x] Display category method, unresolved/inapplicable reasons, and Semantic Neighbors.
- [x] Link available contexts and label any highest contextual tier correctly.

Backend connection: `GET /applications`, `GET /runs/{run_id}/applications/{subject_kind}/{subject_id}`. Exit: explain identity, AI determination, and category for one application using actual returned evidence; demonstrate an unresolved candidate too.

**Verified December 1, 2026** (headless Chrome on the real local app with the 265-event synthetic dataset unless noted):

- List: all 10 applications show, 50 per page. Search ("sla" finds Slack), AI and identity filters, and an empty-result message work. Filters live in the URL under the backend's parameter names. Changing the dataset or dates keeps the filters and returns to page 1. Previous and Next were tested through a proxy reporting 120 results, because the real data fits on one page.
- Known and observed tools have a solid label. Unresolved candidates have a dashed label and their candidate number. The tier column is labelled "Highest contextual tier" with its context count, and inapplicable rows read "Not assessed".
- Detail exit check: Cursor (known tool, catalog match by domain, AI from 3 homepage sentences, category from the catalog) and Workbench (unresolved candidate, blocked homepage, category and risk not applicable) both explain identity, AI and category from the returned evidence. Slack shows an unresolved category with its 15 semantic neighbors and a 34% vote share. Open Canvas AI shows a supplied description as its source.
- Every backend reason code shows a plain explanation plus the raw code. The explanations were taken from the backend source.
- "Back to AI Inventory" returns to the exact filtered list. A back link to another site is ignored. Missing application, missing run and an invalid subject kind each show a clear message.
- Overview links (finishes the Milestone 4 item): headline numbers, the activity breakdowns, departments and categories open the matching filtered list in the same scope. An automated check followed all 40 links in two scopes, and every list's matching events (or known tool rows) equal the Overview number. Department and category filters show as removable chips.
- Keyboard focus is visible on every stop of the detail page, and nothing scrolls sideways at phone width.

- Context links were added in Milestone 6: context numbers on the detail page open the context, and "See on Risk" next to the highest contextual tier opens the Risk list for that tool and run.

## Milestone 6 — Risk investigation and activity drill-down

- [x] Build context table with tier, flags, department, purpose, sensitivity, and supported filters.
- [x] Build context detail with original assessed scope, rule version, facts, reasons, and unknowns.
- [x] Connect application ↔ context ↔ event navigation.
- [x] Build paginated events view using the backend-provided Run/context query.
- [x] Distinguish filtered activity from the original context and eligible-unresolved from inapplicable risk.

Backend connection: `GET /contexts`, `GET /runs/{run_id}/contexts/{context_id}`, `GET /events`. Use these instead of the deprecated assessments endpoint. Exit: analyst can answer “What use is flagged, why, and which events belong to it?” without a global Tool risk claim.

**Verified December 1, 2026** (headless Chrome on the real local app with the 265-event synthetic dataset):

- Exit check: Risk filtered to Flagged lists 4 contexts. Context #5 (Playbooks in Sales) shows why: unapproved, the vendor may train on customer data and no admin controls, under rule version synthetic-demo-risk-v1. "See the 13 events" lists its 13 events. Every tier is described as a property of one usage context, never of the tool.
- Risk list: 9 contexts with tier, application, department, purpose, sensitivity, policy, flag reasons, matching events and observed dates. Tier, policy and flagged filters, plus department, category and application chips, work by click and keep the selected dates. Overview links (flagged contexts, every risk tier and approval status bar, each department's flagged count) were followed automatically: all 21 match `GET /contexts` totals in two scopes.
- Context detail: original assessed scope, facts with unknowns marked "never treated as no", tier reasons, missing facts, flag reasons, metadata row and rule version, plus the rubric for that rule version. Context #7 (all facts unknown) reads Unresolved, never Medium. A missing context, a non-numeric ID and links to other sites are handled.
- Events: built from the backend's `events.query` (run_ids + context_number). Paging was tested on the real 265 events (page 2 starts at evt_000051, page 6 shows 251–265). With a date filter the page says the context was assessed on 32 events, 13 match, and the assessment is not recalculated. A context or candidate filter without exactly one run shows a plain message.
- Navigation: application ↔ context ↔ events in every direction, with back links that name their destination. Nested back links are capped so the URL never grows past about 1,000 characters.
- Eligible but unresolved risk (a context with tier Unresolved and its missing facts) is shown separately from inapplicable risk (no context, with the reason, e.g. identity or AI determination unresolved).
- Keyboard focus is visible on all 28 stops of the events page and all 10 of the context page. No sideways page scroll at phone width.

## Milestone 7 — Evidence inspection and complete core demo

- [x] Build reusable typed evidence resolution and display.
- [x] Show source role/version, applicability, excerpts, model outputs, and truncation.
- [x] Handle unavailable, missing, invalid, and unsupported evidence references.
- [x] Connect citations and source actions from application and risk views.
- [x] Verify the full upload → results → investigation → evidence journey in a browser.
- [x] Review accessibility, responsive behavior, stale-request handling, and meaningful error states across the core UI.
- [x] Document local setup, required services, known limitations, and a reproducible synthetic demo.

Backend connection: `POST /evidence/resolve` plus prior listing/detail APIs. Exit: a teammate completes the core investigation task and opens supporting evidence. Record usability feedback and fixes. This milestone is the core frontend release even if the assistant is still blocked.

**Verified December 1, 2026** (headless Chrome, real backend; the journey used a fresh scratch backend so no existing data was touched):

- Evidence panel: one shared modal panel opened by **Evidence** buttons. It shows the source role with a plain note (vendor claims are "not verified", model output "can be wrong"), the backend's applicability statement verbatim, source type, ID, link, version and dates, the stored record as plain text (never HTML), versions used, and a note whenever the backend shortened a field.
- Evidence actions on the application page (run, evidence sentences, homepage capture or fetch attempt, tool metadata, similar tools, usage contexts), the context page (stored context, run, metadata row) and every event. 23 buttons across 6 real pages opened without an error and covered 6 of 7 source roles. Governance guidance needs the passage collection the backend does not have yet. Real truncation shows on Slack's homepage capture (4,000 of 4,242 characters).
- Errors: not found, unavailable source version, the 501 for passages, the 422 for aggregate numbers, unknown kinds and a lost connection each have a plain message. Only server errors offer Try again.
- Keyboard: focus moves into the panel, Tab stays inside it, Escape or Close closes it and focus returns to the button that opened it.
- Full journey on a fresh backend: empty Overview, Go to Data, upload `activity.csv` (265 events, analyzed in 10 seconds), Overview (2 known AI tools, 244 AI events, 21 unresolved, 4 flagged contexts), See flagged contexts (4), Playbooks in Sales (High, with reasons), metadata and context evidence, its 13 events, event evidence, Playbooks' application page and its homepage capture.
- Stale requests: the journey found that findings cached before an upload stayed empty afterwards. Uploads and reanalysis now refresh every findings view. Lists keep the previous page dimmed while the next loads, and the panel caches resolved evidence.
- Responsive: no sideways page scroll on 12 pages at 320, 375, 768 and 1280px. Keyboard: every tab stop on Overview, Data, AI Inventory, Risk, application, context and events pages shows a focus outline.
- Error states: with the backend unreachable every page shows the "Can't reach the analysis backend" banner and its own message. Unknown URLs get a "Page not found" page with links back, and unexpected rendering errors get a "Something went wrong" page with Try again.
- Docs: the frontend README covers required services, setup, every page, an 8-step demo script with expected numbers, and known limitations.

**Still incomplete:**

- The exit check needs a teammate to complete the investigation task and to record their usability feedback. That session has not happened yet.

## Milestone 8 — Governance assistant when backend contracts are ready

- [ ] Coordinate public HTTP contracts, selected-Batch briefing, session/history needs, scope selection, errors, and citation envelopes with the backend owner.
- [ ] Confirm actual capability availability, including absent document retrieval; do not infer readiness from internal adapters.
- [ ] Build briefing and conversation UI with clear pinned scope.
- [ ] Render claims, interpretations, citations, limitations, and advisory next steps distinctly.
- [ ] Preserve previous messages on failure; support retry and limited/clarification responses.
- [ ] Integrate evidence actions and verify scope remains attached to historical answers.

Backend connection: future public endpoints over existing LangGraph/Gemini and query adapters; exact paths remain TBD. Blocked until those contracts exist. Streaming, generated Python artifacts, and saved chat UI are separate decisions, not assumed initial features. Exit: real backend responses and citations work end to end; advisory text cannot alter stored risk decisions.

## Milestone 9 — Deployment planning and optional extensions

Deferred until local core review:

- [ ] Choose frontend/backend hosting and persistent storage.
- [ ] Decide access control and whether shared multi-user state is supported.
- [ ] Validate long-running upload/reanalysis behavior against hosting timeouts; coordinate async jobs if needed.
- [ ] Protect service credentials and document environment configuration.
- [ ] Agree any export, saved investigation, approval editing, theme, or additional analytics requirements and their backend dependencies.
- [ ] Run hosted acceptance checks before calling deployment complete.

Exit: separately approved hosting scope and verified deployment. No deployment is required to finish the local core frontend.

## Verification and review checklist for every implemented milestone

- [ ] Acceptance behavior demonstrated against the actual contract.
- [ ] Relevant type checks, lint, focused interaction tests, and browser checks pass.
- [ ] Loading, empty, failure, and recovery states tested where applicable.
- [ ] Keyboard access and narrow viewport checked.
- [ ] Offline fixtures and live service checks clearly distinguished.
- [ ] PRD/roadmap updated for real decisions and remaining dependencies.
- [ ] Milestone reviewed together before the next begins.

## Integration dependency: risk version

Main/backend-finish run synthetic-demo-risk-v1. The v2.1 implementation on risk-analysis is not integrated. Before connecting risk UI, confirm the integrated runtime/API enums and preserve Run-specific versions. This is an existing project integration requirement, not a new scoring proposal.
