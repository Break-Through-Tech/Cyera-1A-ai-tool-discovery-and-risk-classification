# Cyera - AI Tool Discovery & Risk Classification

A working prototype that turns raw enterprise application activity into explainable AI-governance findings. It finds the AI tools employees use (including ones on no known list), says what each one does, rates the risk of each *way* it is used, and lets a governance analyst explore the results in a dashboard or by asking an assistant.

**Pipeline:** activity CSV → tool identity → website evidence → AI determination → category → contextual risk → dashboard and assistant.

---

### 👥 **Team Members**

| Name             | GitHub Handle | Contribution                                                             |
|------------------|---------------|--------------------------------------------------------------------------|
|  Shubham Arya   | @Arya25 | Challenge Advisor            |
|  Aram Ramos  | @aramseries  | AI Coach  |
|  Newton Ma      |@newtonma7   |Fellow                  |
|  Elaine Zou      |@elainez-3214        |Fellow   |
|  Katy Ng      |@katy-ng     |Fellow           |
|  Swarna Sre Ganesh Shankar  | @chanabyte    |Fellow           |
|  Seedorf Otchere | @seeedorfff  | Fellow |
|  Dipsha Budhathoki | @rhaeg4r  | Fellow |

---

## 🎯 **Project Highlights**

- Built an end-to-end **AI usage discovery and governance console**: a FastAPI + SQLite backend, a Next.js dashboard, and a LangGraph governance assistant, all reading the same stored, versioned analysis results.
- **AI detection** uses a keyword gate plus an LLM judge (TypeSafe Jev) on each tool's own homepage text. On a frozen held-out test set of fresh, blindly labeled homepages it reached **0.931 macro-F1 / 0.918 accuracy**, against 0.889 / 0.906 for a keyword rule and 0.658 macro-F1 for a TF-IDF model trained on catalog descriptions ([ADR 0002](docs/adr/0002-binary-ai-detection-uses-gated-jev-judge.md)).
- **Category classification** of unseen tools uses a similarity-weighted vote of the 15 most similar catalog tools (`bge-small-en-v1.5` embeddings). It beat TF-IDF, embedding + logistic regression and an LLM 14-way question on held-out data (0.566 accuracy on 2,738 descriptions, 0.528 on 89 homepages), and it abstains when the vote is weak ([ADR 0003](docs/adr/0003-category-classification-uses-semantic-neighbor-vote.md)).
- **Contextual risk** follows a deterministic, versioned rubric built on the OWASP LLM AI Cybersecurity & Governance Checklist and the OWASP Top 10 for LLM Applications (`owasp-usage-risk-v2.1`). Each Usage Context (tool × department × purpose × data sensitivity × interaction type) gets its own Low / Medium / High tier, reasons, framework references and a plain-language explanation. No LLM picks a tier ([rubric](docs/risk-rubric-v2.md), [ADR 0005](docs/adr/0005-contextual-risk-uses-owasp-acceptable-use-matrix.md)).
- **Nothing is hidden.** When a tool's identity or AI status can't be determined, the system says so instead of guessing: the usage is recorded as **Not assessed**, with its reasons, and flagged for review.
- Every decision keeps its evidence (homepage sentences, similar catalog tools, rubric facts, model and rule versions), so an analyst can see *why*, not just *what*.

---

## 👩🏽‍💻 **Setup and Installation**

**Prerequisites:** Git, Python 3.12+, [uv](https://docs.astral.sh/uv/), and Node.js 20+.

1. **Clone the repository**

   ```sh
   git clone https://github.com/Break-Through-Tech/Cyera-1A-ai-tool-discovery-and-risk-classification.git
   cd Cyera-1A-ai-tool-discovery-and-risk-classification
   ```

2. **Install the backend** (creates `backend/.venv` from the pinned `uv.lock`)

   ```sh
   cd backend
   uv sync
   ```

3. **Set up the environment.** Create a `.env` file in the **repository root** (it is git-ignored):

   ```
   TYPESAFE_API_KEY=...   # required to analyze uploads (the Jev AI judge)
   GEMINI_API_KEY=...     # optional: the governance assistant needs both of these lines
   GEMINI_MODEL=gemini-3.5-flash
   ```

   Without `TYPESAFE_API_KEY` you can still browse existing results, but a new analysis fails at the AI-determination step. The backend also needs internet access to fetch vendor homepages; the embedding model downloads once into `backend/var/models`.

4. **Run the backend** (from `backend/`, on http://127.0.0.1:8000; migrations run at startup, API docs at `/docs`)

   ```sh
   .venv/bin/uvicorn app.main:create_app --factory        # macOS/Linux
   .venv\Scripts\uvicorn app.main:create_app --factory    # Windows
   ```

5. **Run the frontend** (in a second terminal, on http://localhost:3000)

   ```sh
   cd frontend
   npm install
   npm run dev
   ```

6. **Load the data.** On the **Data** page, upload `data/synthetic_enterprise_activity/v1/activity.csv`. The analysis runs on upload; then explore **Overview**, **AI Inventory**, **Risk** and **Events**, or open the assistant.

7. **Run the tests** (from `backend/`; no network, key or model download needed)

   ```sh
   .venv/bin/python -m pytest -q
   ```

   `tests/test_end_to_end.py` uploads the synthetic dataset through the HTTP API and checks every scenario against the answer key. More detail: [backend/README.md](backend/README.md), [frontend/README.md](frontend/README.md). Research notebooks live in `notebooks/`, each with its own README describing how to reproduce its results.

---

## 🏗️ **Project Overview**

**Break Through Tech AI Program.** This is our AI Studio challenge project for Break Through Tech AI (Fall 2026). AI Studio pairs Fellows with an industry host on a real problem; we worked with a Challenge Advisor from Cyera and an AI Coach from Break Through Tech, from problem definition and data preparation (September) through modeling (October) to an integrated prototype and demo (November–December).

**Host company and objective.** [Cyera](https://www.cyera.com/) works in data security and governance: helping organizations see and control where their data goes. Our objective was to build a system that automatically **discovers AI tools used across an organization, classifies their business purpose, assesses their governance risk with reasons, and surfaces the findings** to a security or governance analyst. In scope: ingesting activity data, AI vs. non-AI detection (including never-seen tools), 14-category classification, an explainable contextual-risk engine, a dashboard, and a retrieval-grounded conversational assistant. Out of scope: connecting to real enterprise log sources, inspecting content, or making compliance determinations.

**Real-world significance.** Employee AI adoption has outpaced governance. Much of it is "shadow AI": tools used without IT or security approval, often through personal accounts and ordinary web traffic. IBM's 2025 Cost of a Data Breach report linked shadow AI to about 1 in 5 breaches and roughly $670K in added cost per breach. Known-tool lists go stale quickly, and a flag without reasons gives an analyst nothing to act on. This prototype shows how activity data can become an explainable, evidence-backed inventory and triage view. That supports targeted guidance (approve, configure, restrict) instead of blanket bans that push usage further out of sight.

---

## 📊 **Data Exploration**

**Datasets used**

| Dataset | Origin | Format / size | Use |
|---|---|---|---|
| AIToolBuzz 16K AI Tools | [Kaggle](https://www.kaggle.com/datasets/devadigax/aitoolbuzz-com-16k-ai-tools-database) | CSV, 16,762 rows | Known-tool catalog, category labels, AI examples |
| CompanyEnrich SaaS companies | [Hugging Face](https://huggingface.co/datasets/company-enrich/saas-companies) (MIT) | JSONL, 500 rows | Pool of ordinary-software (non-AI) controls |
| Technology Product Categorization | [GitHub](https://github.com/veradureke/Technology-Product-Categorization) | CSV, 1,494 products | Enterprise software descriptions for review |
| Fetched homepages | Live vendor sites | 231–440 pages per labeled sample | AI-detection evaluation, blindly labeled |
| Synthetic enterprise activity | Our generator (`data/synthetic_enterprise_activity/v1`) | CSV, 265 events | The upload the prototype analyzes, with a hidden answer key |

**Preprocessing.** We cleaned AIToolBuzz from 16,762 to **13,701** active tools. We removed 2,723 inactive tools and 338 with no description, canonicalized websites, and flagged 34 duplicate descriptions, 10 description/label conflicts and 500 very short descriptions. Training, validation and test splits are frozen with recorded hashes and seeds, and held-out tools are excluded from the known-tool registry so that "unseen tool" tests stay honest.

**EDA insights.**
- The catalog is imbalanced across its 14 categories: Media And Content Creation has 3,530 tools, Security And Privacy only 166. Descriptions are short (median 53 characters), and catalog labels are noisy and overlapping.
- Catalog text reveals its source. A model could tell AIToolBuzz rows from enterprise rows with 0.994 AUC, so a classifier trained on catalog descriptions learns *where* text came from, not *whether* a product is AI. This pushed us to judge each tool on its own homepage.
- "AI" claims are everywhere: 42% of sampled SaaS homepages make some AI claim, and 9 of 99 sufficient AIToolBuzz homepages showed no AI at all. We therefore defined an AI tool as one whose **own functionality performs AI work** ([ADR 0001](docs/adr/0001-ai-tool-requires-own-ai-functionality.md)); vague marketing leaves the answer unresolved.

**Synthetic activity.** The generator (fixed seed) creates 72 fictional employees across nine departments; 44 of them produce 265 events in 10 applications covering 12 evaluation scenarios. Adoption rates, event counts (negative binomial) and weekday/business-hour weighting are illustrative assumptions, not fitted to real telemetry. Purpose and data sensitivity are supplied context, never inferred. A separate scenario metadata file supplies fictional policy and vendor facts (approval, training on customer data, admin controls). These are **not claims about the real vendors**.

**Challenges and assumptions.** There is no real enterprise telemetry, so scenario frequencies measure coverage, not prevalence. Catalog labels are noisy. Many homepages are thin, blocked or parked, and some tools legitimately can't be decided. We treat "unknown" as unknown everywhere, never as a favorable value.

---

## 🧠 **Model Development**

Each stage is a separate, versioned decision with stored evidence:

1. **Identity resolution** (deterministic). Matches observed domains and names to the cleaned catalog, or keeps them as an observed tool or an unresolved candidate.
2. **Website evidence.** A bounded, robots-aware fetch of each tool's homepage, with main-text extraction.
3. **AI determination.** A keyword/AI-capability regex gate sends pages with no AI signal to non-AI. Every gated page goes to TypeSafe Jev as a typed AI / non-AI / unresolved question over the full text, called AI when `P(ai) ≥ 0.4`. A second request scores sentences as evidence, and AI calls with weak evidence are marked for review. We chose this over TF-IDF + logistic regression, distilled MiniLM/BGE students and a GPT-based judge because it was the most accurate, fast (~0.15 s/page) and cheap (about $0.06 for all development and test runs).
4. **Category classification.** For an AI tool without a catalog category, the text is embedded with `BAAI/bge-small-en-v1.5`, compared to 8,214 training-split catalog tools, and the 15 nearest vote (weighted by similarity). A winning share below **0.469** leaves the category unresolved.
5. **Contextual risk** (deterministic rubric). Three tool-wide facts give a *governance level*, supplied data sensitivity gives an *exposure level*, and a fixed 4×4 acceptable-use matrix gives the tier. Submitting sensitive content to, or granting access to, a poorly governed tool can raise it one step. Usage whose identity or AI status is unresolved is recorded as **Not assessed** (no tier) and flagged.
6. **Governance assistant.** A LangGraph tool-calling workflow (Gemini) over bounded, deterministic query tools and a retrieval corpus of embedded NIST AI RMF and OWASP passages. It cites stored results and can never change a tier ([ADR 0004](docs/adr/0004-governance-agent-uses-bounded-tools-and-langgraph.md)).

**Tuning and training setup.** Thresholds and hyperparameters (`P(ai)` cutoff, review cutoff, `k`, the category cutoff) were tuned only on development or validation data, frozen in `FREEZE*.json` files, and then scored once on held-out test data. AI detection was developed on 440 labeled homepages and tested on 409 fresh, blindly labeled ones. Category models used the frozen `aitoolbuzz-category-v1` train/validation/test splits, plus 106 validation and 89 test homepages. Baselines were a keyword rule (AI detection), TF-IDF + logistic regression (both tasks) and majority class.

---

## 📈 **Results & Key Findings**

**AI detection** (held-out test, 409 fresh homepages):

| Method | Macro-F1 | Accuracy | False alarms | Missed AI | Abstained |
|---|---:|---:|---:|---:|---:|
| Keyword rule | 0.889 | 0.906 | 27 | 5 | 0 |
| GPT-based judge cascade | 0.929 | 0.909 | 6 | 17 | 19 |
| **Keyword gate + Jev judge (chosen)** | **0.931** | **0.918** | 7 | 14 | 15 |

**Category classification** (accuracy when every tool gets a category):

| Method | Test descriptions (2,738) | Test homepages (89) |
|---|---:|---:|
| **Semantic neighbor vote (chosen)** | **0.566** | **0.528** |
| Embeddings + logistic regression | 0.543 | 0.427 |
| TF-IDF + logistic regression | 0.526 | 0.472 |
| LLM 14-way question | 0.485 | 0.494 |

With its abstention cutoff, the vote is about 63–71% accurate on the 55–61% of unseen tools it answers; the rest stay unresolved rather than being forced into a wrong category.

**Risk engine and system.** The rubric is deterministic, so the same facts always give the same tier, and changing any rule creates a new rule version. The end-to-end test uploads the synthetic dataset through the public API and checks every one of the 12 scenarios (identity, AI status, category, tier, investigation flag) and that the overview, inventory, contexts and events endpoints all agree. The same tool can now get different tiers by context: for example, a file upload of confidential data versus an app open.

**Fairness and explainability.**
- Rules never use department, role or employee identity. Department and purpose only group and describe usage, and no employee ID appears in any explanation.
- Unknown facts are never treated as favorable. Unknown data sensitivity is assumed "internal" and always disclosed, and it can never trigger an escalation.
- Every result shows its evidence (homepage sentences, nearest catalog tools with similarities, rubric facts, reason codes with OWASP/NIST references). Errors are therefore visible rather than hidden behind a score.
- Gold labels come from two blind labeling passes by the same model family, so the agreement figures are an upper bound.

---

## 🚀 **Next Steps**

**Limitations**
- Activity and policy facts are synthetic; vendor facts are assumed tool-wide and cannot tell a managed workspace from a personal account.
- AI detection depends on an external API and on homepage text; blocked, thin or parked sites end up unresolved.
- Category accuracy is limited by noisy, overlapping catalog labels, and the cutoff was chosen on only 106 homepages (it reached 0.633 instead of its 0.70 target on the test answers).
- Both held-out samples have now been used, so any change to the gate, prompt, `k` or cutoffs needs freshly labeled pages for an independent claim.

**With more time and resources**
- Connect real activity sources (CASB, proxy/DNS, SSO and SaaS-management logs) and identify account/workspace scope.
- Fetch deeper pages in a bounded way for unresolved tools, and enrich vendor facts (training opt-out, retention, SSO) automatically.
- Add continuous monitoring with alerts on new or fast-growing tools, and map the rubric to further frameworks such as ISO/IEC 42001.
- Run a larger, independent labeling round, and run usability studies with governance analysts.

**Additional data and techniques**
- More labeled homepages and enterprise product descriptions, cleaner category taxonomies, and organization-specific policy rules.
- Fine-tuned or distilled local classifiers to remove the external-API dependency, and an evaluation set for the assistant's answer quality.

---

## 📝 **License**

Specify how your project can be used by others. Choose an appropriate license and link it here (e.g., MIT, Apache 2.0). Make sure your Challenge Advisor approves of the selected license type. 

**Example:**
This project is licensed under the MIT License.

---

## 📄 **References**

- OWASP, [LLM AI Cybersecurity & Governance Checklist v1.1](https://genai.owasp.org/resource/llm-applications-cybersecurity-and-governance-checklist-english/) and [Top 10 for LLM Applications](https://genai.owasp.org/llm-top-10/).
- NIST, [AI Risk Management Framework (AI RMF 1.0)](https://www.nist.gov/itl/ai-risk-management-framework).
- IBM, [Cost of a Data Breach Report 2025](https://www.ibm.com/reports/data-breach).
- Xiao et al., BAAI [`bge-small-en-v1.5`](https://huggingface.co/BAAI/bge-small-en-v1.5) embedding model.
- Datasets: [AIToolBuzz 16K AI Tools](https://www.kaggle.com/datasets/devadigax/aitoolbuzz-com-16k-ai-tools-database), [CompanyEnrich SaaS companies](https://huggingface.co/datasets/company-enrich/saas-companies), [Technology Product Categorization](https://github.com/veradureke/Technology-Product-Categorization).
- Design decisions: [docs/adr/](docs/adr/); domain vocabulary: [CONTEXT.md](CONTEXT.md); plan: [PROJECT_PLAN.md](PROJECT_PLAN.md).

---

## 🙏 **Acknowledgements**

Thank you to our Challenge Advisor **Shubham Arya** and the Cyera team for the problem, guidance and feedback; to our AI Coach **Aram Ramos** for supporting the team throughout AI Studio; and to the **Break Through Tech AI** program staff and TAs for making this project possible.
