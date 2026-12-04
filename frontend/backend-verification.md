# Backend verification and design alignment

Verified November 25, 2026 after fetching remote branches. This separates repository requirements, implemented behavior, and frontend design work. An open issue alone is not evidence that code is missing.

## Branch baseline

| Branch | Fetched commit | Finding |
|---|---|---|
| main | d271c83de9b9bf222546612f9bb66fd108ce247c | Primary integration baseline; includes assistant query adapters and investigation read APIs. |
| backend-finish | 7f009a5fa35f096204edf7bbe14d7b712337a4af | Fully contained in main; main has 20 additional commits, this branch has no exclusive commits. |
| risk-analysis | e090b40 | Two exclusive risk implementation commits; not integrated into main. |
| frontend | c0e3900 | Backend and scope files match main; adds frontend planning documents. |

No branch was merged as part of this verification. The frontend already contains the inspected main backend baseline.

## Implemented on main

- CSV upload and validation, persistent Batches, synchronous analysis, Run history and reruns.
- Identity resolution, website evidence, AI determination, category classification, contextual assessment storage, provenance and versioned results.
- Scope-aware overview and application listings/details; context listings/details; event listings; evidence resolution. These are available backend capabilities, even where the HTML prototype still shows a placeholder.
- Shared Batch/Run, event-time, department and supported findings filters; returned coverage and selection semantics. Frontend must use returned metrics rather than total a paginated subset.
- Gemini adapter, LangGraph assistant structure, tracing and read-query adapters. These internal pieces are not a public chat API.

Evidence: [application routes](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/blob/d271c83de9b9bf222546612f9bb66fd108ce247c/backend/app/main.py), [project scope](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/blob/d271c83de9b9bf222546612f9bb66fd108ce247c/PROJECT_PLAN.md), [assistant integration](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/blob/d271c83de9b9bf222546612f9bb66fd108ce247c/docs/assistant-integration.md), [CSV contract](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/blob/d271c83de9b9bf222546612f9bb66fd108ce247c/backend/app/ingestion/activity.py).

## Actual remaining integration work

### Confirmed risk rubric is not the integrated runtime

Main's team-confirmed [risk rubric v2.1](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/blob/d271c83de9b9bf222546612f9bb66fd108ce247c/docs/risk-rubric-v2.md) differs from the evaluator on both main and backend-finish. Their runtime still uses `synthetic-demo-risk-v1`, with High, Medium, Lower and unresolved. V1 primarily uses tool-level policy/training/admin-control facts; grouping events into contexts does not itself make department, purpose or sensitivity change the assigned tier.

The v2/v2.1 evaluator is implemented separately on risk-analysis in commits `985b71a` and `e090b40`. It introduces Low, Medium, High, unresolved and not_assessed, with usage-aware rules. This is an integration gap in the requested baselines, not an implementation missing from every branch. [Main evaluator](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/blob/d271c83de9b9bf222546612f9bb66fd108ce247c/backend/app/pipeline/risk.py); [risk-analysis evaluator](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/blob/e090b40/backend/app/pipeline/risk.py).

Update: `main` has since integrated the v2.1 evaluator, and usage whose identity or AI status is unresolved is now saved as `not_assessed` Usage Contexts as on risk-analysis (see [ADR 0005](../docs/adr/0005-contextual-risk-uses-owasp-acceptable-use-matrix.md)).

Before production frontend risk integration, reconcile the selected evaluator, API enum/schema compatibility, stored Run versions and tests. Do not silently relabel Lower to Low or treat not_assessed as unresolved. Do not merge risk-analysis just to make a mockup work.

### Assistant public transport and retrieval

Main has no registered public chat route. Public request/response envelopes, conversation/scope orchestration and the planned trace-inspection interface still need implementation/integration. `retrieve_context` has no implemented retrieval service or versioned document corpus in main. Existing Gemini/query adapters do not establish an end-to-end grounded chat feature. [Integration plan and remaining phases](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/blob/d271c83de9b9bf222546612f9bb66fd108ce247c/docs/assistant-integration.md); [issue 80](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/issues/80); [issue 79](https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification/issues/79).

The repository's selected-Batch briefing milestone precedes its broader database-wide assistant ambition. Preserve that eventual scope without inventing endpoint names. Generated Python remains a documented deferred capability until an isolated execution/provenance path exists.

### Evidence limits

This pass inspected code, scope documents, branch ancestry and issues. It did not perform a live model/retrieval evaluation. Previously recorded baseline verification was 499 tests plus 7 subtests passed, with one live test skipped; that is not proof of live Gemini, retrieval or model quality. Open adapter/API issues may lag merged code. Broader evaluation work should be tracked against its actual acceptance evidence.

## Design work needed against existing scope

These are frontend gaps, not requests for new backend features:

1. Provide all-Batch overview → dedicated Batch dashboard → application/context investigation. Show actual selected successful Runs, event-time bounds and coverage warnings; support historical Run navigation.
2. Align headline metrics with confirmed scope: distinct confirmed AI Tools, AI-positive events, AI-unresolved events, and flagged contexts. Keep risk distributions and stage uncertainty as supporting views; unresolved stages may overlap.
3. Use observed applications, defaulting to AI-positive while retaining non-AI and unresolved records. Expose supported identity, category, department, policy, risk and flag filters; use supported name/domain search only.
4. Show candidate-level identity/AI/category evidence, context reasons, assessed scope, rule version, missing facts and source lineage. Evidence and event placeholders must connect to existing APIs during implementation.
5. Show real empty, failed, partial-coverage and historical-result states. Never turn unavailable trend coverage into zero activity.
6. Treat the varied per-department sample tiers in the HTML as illustrative; they do not demonstrate v1 behavior. Assistant replies and upload progress are simulations, not live API output.

## Approved visual refinement pass

Preserved Inter, violet navigation, pink accents and white workspace. Added semantic risk text/background/chart tokens, darker readable status text, larger key labels/captions, tabular numbers, visible upload focus, drawer focus restoration, narrow-breakpoint navigation handling and clearer demo labels. Mirrored semantic colors and key typography in the pen canvas and marked badge/status components reusable.

The prototype remains a design artifact. Its local CSV precheck now includes event_id, normalized headers, duplicate identifiers and UTC timestamp shape; backend validation remains authoritative. Its 5 MB safeguard and CSV export are explicitly demo behavior, not inferred backend requirements.

## Not missing backend scope

Authentication/user management, approval workflows, notifications, enforcement, automatic retraining and end-user deletion are not part of the confirmed initial read-only application. Export is not a confirmed API requirement. Synchronous upload is the chosen behavior, so a live phase/progress endpoint is not automatically a gap. Deployment remains later by user choice.

## Next milestone

Finish the design handoff against the frontend gaps above, then implement one complete local slice and review it together. Core frontend milestones can proceed against main; assistant integration waits for its public contracts. Record the risk baseline decision before wiring tier-dependent UI.

## Refinement validation

JavaScript syntax and repository whitespace checks passed. Browser checks confirmed drawer background inertness, restored opener focus, responsive sidebar collapse and backdrop dismissal; the 390px viewport has no page-level horizontal overflow. Native canvas screenshot inspected after edits. Risk label contrast: High 6.05:1, Medium 5.80:1, Lower 5.67:1, unresolved 7.03:1; success text on white 6.33:1. These are targeted checks, not a full accessibility certification.
