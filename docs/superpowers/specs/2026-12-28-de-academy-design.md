# DE Academy — Design

**Date:** 2026-12-28
**Status:** Draft for approval
**Owner:** the student (single user)
**Repo:** `/home/yss/workspace/de_academy` (new)

## 1. Intent and why

DE Academy is a private, local training app for one experienced developer
preparing for **Senior/Staff Data Engineering** interviews. It complements
`dsa_academy` (algorithmic interviews) with the topics DE interviews actually
ask: data-heavy Python (streams, generators, concurrency, pipelines, file/IO
trade-offs), SQL (windowing, joins, dedup, sessionization), PySpark
(transformations, partitioning, shuffles, cache/persist, window functions),
plus conceptual/platform questions and Databricks certification-style MCQs.

`dsa_academy` already proves the learning loop: authored content, progressive
hints, isolated code execution with visible/hidden tests, Socratic tutor,
interview simulation, XP/mastery/streaks, responsive PWA shell. DE Academy
**reuses that codebase** (copied once, then evolves independently) with a
domain model and execution engines that fit data engineering.

Seed material already lives in `/home/yss/workspace/study_DE_interviews`:
question lists (`questions/*.md`), runnable solutions (`python/`, `sql/`,
`pyspark/`), written conceptual answers, and scraped Databricks cert MCQ JSON.
In addition, LeetCode question metadata/content is fetched **once** using the
student's own account and shown as a browsable "LeetCode Bank" with source
attribution.

## 2. Goals

- A local app the student can open daily with one command (`make dev`),
  running side by side with `dsa_academy` (own DB, own ports).
- Three study tracks with an original study loop: **Python**, **SQL**,
  **PySpark**, plus **Concepts** for explain-style questions and MCQs.
- One content format for all questions, stored as files (YAML + Markdown +
  starter/reference code) and validated at startup and by
  `make validate-content`.
- Deterministic local execution per track: Python stdlib subprocess, SQL on
  DuckDB, PySpark on local Spark (portable JRE). No Docker, no external DB.
- Reuse from `dsa_academy`: progress/XP/streaks/mastery, hints, tutor, quiz,
  interview simulation, CodeMirror workspace, mobile/PWA shell, local-only
  safety, hidden-test confidentiality.
- Migrate the existing `study_DE_interviews` question bank into app content
  (code harness, tests, hints, approach notes, conceptual answers, cert MCQs).
- One-time LeetCode extraction with the student's account: catalog + user
  status + statement/example metadata where available, attributed and kept
  local (gitignored raw data); browse/filter in the app; no scheduler.
- Everything except LLM chat works offline.

## 3. Non-goals (this release)

- Multi-user/auth, remote deployment, sharing, production hardening.
- Continuous/scheduled web syncing; scraping sources other than LeetCode.
- Auto-generating graded tests/references for arbitrary LeetCode questions
  (LeetCode imports are a catalog/statement bank; graded questions require
  authored local fixtures/tests/reference).
- Porting the Algorithm Playground or any DSA pattern content.
- Adaptive difficulty, spaced repetition, analytics beyond the dashboard.
- Containerized runner, voice interviews, LLM question generation.
- Storing credentials/passwords; only a user-supplied session cookie (env).

## 4. Anti-goals

- Copying `dsa_academy` wholesale and leaving dead DSA/playground code behind.
- Claiming LeetCode or Databricks content is original or official; omitting
  attribution/source links.
- Committing fetched LeetCode data, raw scrape dumps, or session cookies to
  git. (Converted, attributed Databricks quiz YAMLs are curated content and
  are committed; the raw scrape JSON stays in `study_DE_interviews/`.)
- Grading conceptual answers by keyword matching as if they were code tests.
- Rewarding hint/reference reveals as mastery; breaking independent-solve
  semantics.
- Letting student code (SQL DDL/DML, Spark jobs, Python) run in the API
  process, or leaking hidden tests in responses, tutor, or interview prompts.
- Making PySpark slow to use: one JVM per submission, not per test case.

## 5. Constraints

- Single user, local only; dev servers on `127.0.0.1` by default (trusted-LAN
  binding only if the student opts in, same as `dsa_academy`).
- Backend: Python **3.12** (matches `dsa_academy`; PySpark 4.x supports it),
  FastAPI, SQLAlchemy 2.x, SQLite, Pydantic v2, `uv`.
- Additional backend deps: `duckdb`, `pyspark`, `pandas` (only if needed for
  DataFrame comparison). PySpark needs a JRE: reuse the portable Temurin 17
  from `study_DE_interviews/.tools/jdk-*` (copied or referenced by
  `JAVA_HOME`), with a `setup_env.sh`-style bootstrap that re-downloads if
  missing.
- Frontend: React + TypeScript, Vite, CodeMirror 6 (Python + SQL languages),
  Tailwind + shadcn/ui, TanStack Query, `npm`, `oxlint`, `vitest` — same as
  `dsa_academy`.
- Content is files under `content/`; the content tree is the source of truth.
- LeetCode session cookie comes from the environment / gitignored `.env`
  (`LEETCODE_SESSION`, `LEETCODE_CSRF_TOKEN`), is never written to the DB,
  logs, or repo, and is used only by the one-time fetch script.
- Secrets (LLM keys, LeetCode cookie) never in DB, logs, or repo.
- Core app works with no LLM configured.

## 6. Approaches considered

### 6.1 New app vs. extending `dsa_academy` (decided by student)

- **New sibling app, reusing `dsa_academy` (chosen)** — copy the proven
  backend/frontend scaffold into `/home/yss/workspace/de_academy`, prune the
  DSA/playground specifics, and add the DE domain and runners.
  `dsa_academy` stays untouched; each app can evolve and run side by side.
- **Extend `dsa_academy` with DE lessons** — one app to run, shared progress,
  but its content schema, mastery model, and UI are built around DSA patterns
  and the Playground; DE needs three execution engines and non-coding question
  types, so the domain would fork inside one codebase and risk breaking DSA.
- **Separate content tooling only** — build a pack of scripts/notebooks, no
  app; cheapest, but loses the guided loop, tutor, interview mode, and
  progress that make the study tool worth reusing.

### 6.2 How to reuse the code

- **Fork-and-prune copy (chosen)** — `git init` a new repo and copy the
  backend/frontend source, configs, Makefile, and selected tests from
  `dsa_academy`, then adapt names/domain and delete playground/DSA modules.
  Fast, no shared-package coupling, each app ships independently. Cost:
  bug fixes are duplicated.
- **Shared Python/TS packages in a monorepo** — single place for runner,
  tutor, and UI shell; but requires refactoring `dsa_academy` first and ties
  the two apps' release cycles, which is not the priority.
- **Git submodule / template sync** — brittle across divergent domain models.

### 6.3 Question model

- **Three explicit question types (chosen)** — `coding` (engine: python, sql,
  or pyspark), `conceptual` (statement + model answer + self-rating), and
  `mcq` (quiz banks). Fits the source material: many DE questions are
  "explain" questions, cert questions are multiple-choice, and the rest are
  runnable code. Each type has its own honest grading contract.
- **Everything as a coding problem** — forced; explain-type and cert MCQs
  would become awkward fake tests, and authoring cost explodes.
- **Separate mini-apps per topic** — duplicates shell/tutor/progress; poor UX.

### 6.4 Code execution per track

- **Subprocess per submission with engine-specific harness (chosen)** —
  Python in `python -I` (reuse `dsa_academy`), SQL in a subprocess using
  DuckDB in-memory, PySpark in a subprocess that boots one local
  `SparkSession` for all cases of the submission. Same isolation threat model
  as `dsa_academy` (contains accidents, not malicious code).
- **In-process execution** — rejected: crashes/OOM/timeouts would hit FastAPI.
- **Docker / PySpark cluster / Spark Connect** — unnecessary dependency for a
  single local user; keep engine adapters behind a common runner interface.
- **Judge0 / external sandbox** — network/dependency and content exfiltration
  concerns; overkill.

### 6.5 LeetCode extraction

- **One-time authenticated GraphQL fetch into a local bank (chosen)** — a
  manual `make fetch-leetcode` script with the student's session cookie pulls
  catalog metadata, study-plan membership, solved status, and (where the
  account can access) statements/example schemas. Stored gitignored; imported
  into SQLite and browsable in-app with filters and source links. Re-running
  the script manually refreshes; nothing automatic.
- **Scrape HTML pages / browser automation** — brittle, heavier, fights
  anti-bot measures; GraphQL is stable and the user's session authenticates.
- **No fetch; author everything locally** — misses real interview questions
  and the student's current solved/unsolved priorities.

## 7. Architecture

Same shape as `dsa_academy`, new domain:

- **Backend** (`backend/app/`): FastAPI app created in `main.py`; lifespan
  initializes SQLite, loads and validates tracks/questions/quizzes, stores
  settings, `ContentRegistry`, runner adapters, progress service, tutor
  provider, and LeetCode bank service. Routers in `api/`, schemas in
  `schemas/`.
- **Execution adapters** (`app/services/`):
  - `runner.py` + `harness_source.py` — the existing isolated subprocess
    runner and Python case harness (reused).
  - `sql_runner.py` + `sql_harness_source.py` — DuckDB harness subprocess.
  - `pyspark_runner.py` + `pyspark_harness_source.py` — Spark local harness
    subprocess (JRE bootstrap, one SparkSession).
  - `grading.py` — builds engine-specific case specs and redacts hidden
    results uniformly.
- **Content** (`content/`): tracks, questions (`coding`/`conceptual`),
  quizzes (MCQ banks).
- **LeetCode** (`scripts/fetch_leetcode.py`, `app/services/leetcode.py`,
  `app/api/leetcode.py`, frontend Bank page): one-time fetch + local bank.
- **Domain rules** (`app/core/`): XP, streaks, hint attribution, mastery —
  same semantics as `dsa_academy`.
- **Persistence** (`app/services/progress.py`): question progress, attempts,
  hints, mistakes, XP, tutor messages, interview sessions, concept reviews,
  LeetCode bank rows.
- **LLM** (`services/tutor.py`, `tutor_providers.py`, `tutor_prompts.py`):
  reused provider factory (OpenAI-compatible default, Anthropic, disabled);
  prompts adapted to DE tracks, questions, approach notes, and engine results.
- **Frontend** (`frontend/src/`): pages Dashboard, Tracks, Question (coding
  workspace), Study (conceptual), Quiz, LeetCode Bank, Interview; shared
  shell, editor, results, tutor, mobile/PWA components from `dsa_academy`.
- **Ports**: backend `127.0.0.1:8010`, Vite `localhost:5180`, so both apps can
  run at once. Own SQLite DB at `de_academy/data/de-academy.db`.

### 7.1 Reuse map from `dsa_academy`

| Area | Decision | Notes |
|---|---|---|
| `backend/app/{config,db,core,schemas}` | Reuse + adapt | Rename `pattern`→`track`; question terminology; ports/env prefix `DE_` |
| `services/runner.py`, `harness_source.py` | Reuse | Python case harness; keep POSIX limits/timeouts/JSONL partial results |
| `services/grading.py` | Adapt | Dispatch on engine; same hidden-case redaction contract |
| `services/progress.py` | Adapt | Track summaries; include `concept_reviews`; quiz stays DB-free |
| `services/tutor*.py` | Reuse + adapt | New context/prompts; guardrails kept (no full solution below hint level 5) |
| `services/interview.py` | Adapt | Track selection instead of pattern; coding questions only |
| `content/{registry,schema}.py` | Adapt | Question types + engine-specific test schemas |
| Playground backend/frontend/content/tables | **Delete** | DSA-only |
| DSA patterns/problems/quizzes content | **Replace** | DE tracks/questions/quizzes |
| Frontend shell, editor, results, hint ladder, tutor, interview, dashboard, mobile/PWA | Reuse + adapt | SQL track adds CodeMirror SQL mode and tabular results rendering |
| `quiz` page/components | Adapt | Generic MCQ banks (Databricks cert + authored) |

### 7.2 Domain model

- **Track**: `python`, `sql`, `pyspark`, `concepts` — top-level study areas
  (`content/tracks/<slug>.yaml` with title, description, topics, order,
  study notes). Topics are lightweight labels within a track. Conceptual
  questions are filed under the subject track they test (`python` for
  at-least-once idempotency, regex limits; `pyspark` for narrow vs wide,
  cache vs persist); `concepts` holds cross-cutting data-platform topics
  (modeling, CDC, warehousing, streaming) and imported Databricks cert
  quizzes that are not clearly tied to one track.
- **Question** (`content/questions/<track>/<slug>/`):
  - `type: coding` — engine `python` | `sql` | `pyspark`.
  - `type: conceptual` — explain-style question with a model answer.
  - MCQ items live in quiz banks (`content/quizzes/<bank>.yaml`), not as
    standalone question folders.
- **Question metadata**: slug, title, track, topic, difficulty
  (`beginner`/`intermediate`/`advanced`), estimated_minutes, tags, optional
  source attribution (e.g., LeetCode slug/url, Databricks cert source),
  estimated time/space complexity (coding), engine, function signature (for
  Python/PySpark), and approach note (`approach.md`, from existing solution
  docstrings; shown after passing or at hint level 5).

### 7.3 Content formats

All coding questions: `meta.yaml`, `statement.md`, `approach.md`,
`hints.yaml` (4 hints; levels reveal strictly 1→4, level 5 = reference),
`starter.*`, `reference.*`.

Python coding (`engine: python`):
- **cases mode** (default): function `function_name(args...)`; `tests.yaml`
  has `cases` with `args`, `expected`, `visible` (≥2 visible, ≥4 hidden),
  JSON-serializable.
- **operations mode**: for stateful/class questions (e.g., LRU cache, rate
  limiter), `tests.yaml` has operation sequences (constructor/method calls
  with expected returns, LeetCode-style).
- **script mode**: for streams, generators, concurrency, file/pipeline
  questions where JSON cases are insufficient; content supplies
  `visible_test.py` and `hidden_test.py` asserting against the student's
  `solution.py` module. Tests run in the isolated temp dir with resource
  limits; hidden scripts are never sent to the client, and hidden output is
  redacted to pass/fail. Each script reports pass/fail.
- Student submits one file; the runner imports it as `solution`.

SQL coding (`engine: sql`):
- `starter.sql` / `reference.sql` (a single SELECT/CTE query).
- `tests.yaml`: `schema` SQL (DDL + seed) and `cases` (name, visible,
  `expected` rows as lists, `order_matters` default false). Each case runs in
  a fresh in-memory DuckDB in one subprocess; student SQL runs after the
  schema/seed, rows are normalized to JSON values and compared. NULL equals
  NULL; numeric/string normalization is explicit. Multi-statement submissions
  are rejected with a clear error. Dialect: DuckDB, per
  `study_DE_interviews`.

PySpark coding (`engine: pyspark`):
- `starter.py` / `reference.py`: a function taking `spark` plus named
  DataFrame/args, returning a DataFrame (or scalar/list).
- `tests.yaml`: `tables` fixtures (`name: {schema: [[col, type], ...],
  rows: [[...], ...]}`) and `cases` (`inputs` naming tables/args, `expected`
  rows, `order_matters` default false, `visible`). The harness boots one local
  `SparkSession` per submission (`local[1]`, UI off, shuffle partitions 2,
  bounded driver memory), builds DataFrames with explicit schemas, calls the
  function, collects results, and compares. Generous timeout (e.g., 120 s)
  since JVM startup dominates; one subprocess per submission, not per case.

Conceptual (`type: conceptual`):
- `meta.yaml`, `statement.md`, `answer.md` (model answer in Markdown,
  optionally source links). UI reveals the answer on demand and records a
  self-rating (`got-it` / `needs-review`); no automated grading.

MCQ quizzes (`content/quizzes/<bank>.yaml`):
- Bank per subject (e.g., `databricks-associate`, `databricks-professional`,
  plus authored topic banks). Each item: id, prompt (Markdown), options,
  correct option(s) (single or multi-select), explanation, optional source
  attribution. Graded in the browser like `dsa_academy`'s quiz (no XP, no DB
  rows); answers and explanations shown after choice. Databricks cert items
  are converted once from `study_DE_interviews/scrap_data/*.json` into
  committed YAML banks, flagged `community-recall`, after a review pass for
  malformed/ambiguous items (raw JSON is not copied into this repo).

### 7.4 Seed content migration

From `/home/yss/workspace/study_DE_interviews`:
- **Python**: all 39 items from `questions/python.md` (student decision
  2026-12-28: author items 7–37 in this release, not deferred). The 8 items
  with code (`q1`–`q6`, `q38`, `q39`) use those files as references with
  their assertions converted into `tests.yaml` cases (or script tests); the
  31 items with only prose answers get reference code, visible/hidden tests,
  starter stubs, and 4 hints authored from `python/python-questions.md` /
  `study-guide-python.md`. Explain-type items (e.g., at-least-once vs
  exactly-once, regex limits) become `conceptual` questions.
- **SQL**: 6 items from `sql/qN_*.py` → `coding` with schema/seed fixtures and
  expected rows from the existing assertions; starter is a query skeleton.
- **PySpark**: 6 items from `pyspark/qN_*.py` → `coding`; assertion demos
  converted to table/case fixtures. Spark bootstrap (`spark_env.py` logic)
  moves into the PySpark harness; students never import it.
- **Databricks cert MCQs**: `scrap_data/*.json` (associate 1–4,
  professional 1–5) → quiz banks with attribution.
- Gaps (missing assertions, hints, conceptual answers) are authored during
  migration; every coding question must have ≥2 visible and ≥4 hidden cases
  (or visible/hidden test scripts) and a reference passing through the real
  runner via `make validate-content`.

### 7.5 LeetCode one-time extraction

- **Script**: `scripts/fetch_leetcode.py`, invoked via
  `make fetch-leetcode`. Reads `LEETCODE_SESSION` and `LEETCODE_CSRF_TOKEN`
  from env / gitignored `.env` (documented in `.env.example`). Missing cookie
  → warn and fetch the public catalog only.
- **GraphQL queries** (POST `https://leetcode.com/graphql`, browser-like
  headers, cookie + `x-csrftoken`):
  - `problemsetQuestionList` for `database` (SQL) and `pandas` tags: frontend
    id, title, slug, difficulty, tags, acceptance rate, premium flag, and
    authenticated `status` (solved/attempting/todo) plus submission counts
    where available.
  - LeetCode study-plan membership/order (`top-sql-50` and the pandas
    introductory plan) to approximate "most-used" ordering.
  - For non-premium questions accessible to the account, `question(slug)`
    content (HTML) and example testcases/SQL schema if returned. The
    student's account has **no Premium** (student decision 2026-12-28), so
    premium questions are catalog-only and flagged; no company/frequency
    fields are expected.
  - The student adds `LEETCODE_SESSION` and `LEETCODE_CSRF_TOKEN` to the
    gitignored `de_academy/.env` so the fetch is verified end-to-end during
    implementation.
- **Storage**: raw JSON under `scrap_data/leetcode/` (gitignored); normalized
  rows in SQLite `leetcode_questions` (all fields + local statement path +
  `fetched_at`). Re-running upserts; no scheduler, no background job.
- **App surface — "LeetCode Bank" page**: searchable/filterable list and
  detail view (rendered statement, attribution + link to
  `leetcode.com/problems/<slug>`, difficulty/tags/acceptance, study-plan
  membership, user status). Marked personal/local use. Bank items are not
  gradable in-app; converting one into `content/questions/` requires authored
  fixtures/tests/reference — not automated.

### 7.6 Persistence and domain rules

- Tables (renamed from `dsa_academy`, fresh SQLite): `question_progress`,
  `attempts`, `hint_reveals`, `mistakes`, `xp_events`, `tutor_messages`,
  `interview_sessions`, `interview_messages`, `concept_reviews`,
  `leetcode_questions`, `app_meta`. No playground tables.
- Preserve `dsa_academy` rules: hints strictly 1→4 with level 5 reference;
  XP only on first passing submit with hint multiplier; mastery is
  best-solve-ever with independent re-solve upgrade; streak = any local day
  with a coding attempt or concept review; hidden inputs/expected/actual/
  error details never leave the server (visible cases may include a sanitized
  traceback); manual mistake classification upserts by `attempt_id`.
- Conceptual reviews write only `concept_reviews` (no XP, no mastery); quizzes
  write nothing and award no XP.
- Interview sessions hide hints/reference/approach until finished and use
  coding questions from the chosen track(s); submissions count as normal
  attempts; report verdict parsed from its first `Verdict:` line.

### 7.7 API sketch

Reuse the `dsa_academy` router shape renamed to questions/tracks:
- `GET /api/meta`, `GET /api/profile`, `GET /api/dashboard`
- `GET /api/tracks`, `GET /api/tracks/{track}`, `GET /api/questions/{slug}`
- `POST /api/questions/{slug}/run`, `/submit`, `/hints/{level}`,
  `/mistakes`, `GET/POST/DELETE /api/questions/{slug}/messages` (tutor SSE)
- `POST /api/questions/{slug}/concept/reveal`, `/concept/rate`
- `GET /api/quizzes`, `GET /api/quizzes/{bank}` (answers/explanations still
  client-side; no DB writes)
- `GET /api/leetcode/questions`, `GET /api/leetcode/questions/{slug}`
- `POST/GET /api/interview/sessions`, `/messages` (SSE), `/finish`, report.

### 7.8 Frontend pages

- **Dashboard**: continue card, XP/level/streak, per-track mastery, recent
  activity, concept review counts.
- **Tracks**: track cards with topic grouping, question counts, mastery;
  track detail lists coding + conceptual questions.
- **Question workspace**: statement, hint ladder, engine-appropriate editor
  (Python editor + completion for Python/PySpark; SQL editor with DuckDB
  keywords for SQL), run visible / submit all, results panel (per-case list;
  SQL renders result tables; PySpark shows output/errors), approach notes
  after solve, mistake picker, tutor panel, mobile view tabs.
- **Study (conceptual)**: question, optional hint prompts, reveal model
  answer, self-rating, tutor.
- **Quiz**: bank list and MCQ runner.
- **LeetCode Bank**: filters (tag/difficulty/plan/status), search, detail
  with statement + source link + status. Premium questions show metadata and
  outbound link only.
- **Interview**: track/difficulty/time setup, timer, hidden-hint workspace,
  conversational interviewer, report.

## 8. What's left to the builder

- Exact Pydantic/YAML schemas for each test mode and quiz bank (bound the
  formats above; keep validation errors clear).
- Harness implementation details (JSONL protocol, DuckDB type normalization,
  PySpark DataFrame comparison/schema coercion) and JRE discovery order
  (`JAVA_HOME`, then `backend/.tools/jdk-*`, then `setup_env.sh`).
- Which Python items use cases vs operations vs script mode, and converting
  each existing assertion into visible/hidden cases.
- Quiz conversion mapping from the scraped JSON format; flagging ambiguous
  items for review.
- Exact LeetCode GraphQL field names and study-plan slugs, verified against
  the live API with the student's cookie at implementation time.
- Plan-level milestones, test list, and file-by-file implementation order.
- Content wording for hints/statements during migration (keep existing
  docstring approach notes as `approach.md`).





