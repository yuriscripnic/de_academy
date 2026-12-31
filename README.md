# DE Academy

A private, local training app for experienced developers preparing for
Senior/Staff Data Engineering interviews. It complements `dsa_academy` with
data-heavy Python, SQL (DuckDB), PySpark (local Spark), conceptual
data-platform questions, and Databricks certification-style MCQs.

Design spec: `docs/superpowers/specs/2026-12-28-de-academy-design.md`.
Implementation plans: `docs/superpowers/plans/`.

## Status

- Foundation app: FastAPI backend + React/Vite frontend, three isolated
  execution engines (Python, DuckDB SQL, local PySpark), study loop with hints,
  XP, mastery, streaks, tutor and interview SSE endpoints, quiz banks, and
  content validation.
- Content bank: 4 tracks, 49 code-backed coding questions (37 Python, 6 SQL,
  6 PySpark), each with hints, approach notes, and hidden tests; 30
  conceptual questions; and 2 Databricks certification quiz banks
  (201 associate + 261 professional community-recalled items).
- LeetCode Bank: one-time authenticated catalog/statement fetch
  (`make fetch-leetcode`), local SQLite bank, API, and frontend Bank page
  with filters, solved status, study-plan membership, and outbound links.
  Raw fetched data stays gitignored under `scrap_data/leetcode/`. Verified
  locally with 338 database+pandas questions (120 statements, 218 premium/
  metadata-only), 50 `top-sql-50` and 15 `introduction-to-pandas` plan rows.
- Workspace UX: `print`/stderr output is visible per case and at run level in
  the results panel (8 KB cap; hidden cases redacted), code auto-saves a draft
  every 5 seconds without recording an attempt, and the coding workspace has a
  **← Back** button to return to the previous screen (falling back to the
  track page). The mobile editing toolbar starts with the four arrow buttons
  in order ←, ↑, ↓, →.

## Requirements

- Python 3.12 via `uv` (`cd backend && uv sync`; `uv` fetches 3.12).
- Node.js + `npm` for the frontend.
- A Java 17 runtime for PySpark: run `make setup-jre`. It copies the portable
  Temurin JRE from `../study_DE_interviews/.tools/` when present, otherwise
  downloads one into `backend/.tools/`.

## Commands

```bash
make install          # backend uv sync + frontend npm install
make setup-jre        # ensure a Java 17 runtime is available for PySpark
make start            # start backend + frontend together (./start.sh)
make dev-backend      # FastAPI on http://127.0.0.1:8010
make dev-frontend     # Vite on http://localhost:5180 (proxies /api -> 8010)
make test             # backend pytest + frontend vitest
make check            # ruff, mypy, pytest, oxlint, tsc, vitest
make validate-content # runs every content reference through the real runners
make convert-quizzes  # regenerate Databricks quiz banks from ../study_DE_interviews/scrap_data
make fetch-leetcode   # one-time LeetCode catalog + statement fetch (needs .env cookies)
make build            # frontend production build
```

In this environment `uv run ...` can exit 120 silently; after `uv sync`, call
`backend/.venv/bin/...` directly (the Makefile does).

## Layout

- `backend/app/` — FastAPI app.
  - `api/` — routers: meta, catalog, quiz, questions, tutor, interview.
  - `content/` — schema, registry/validator, `validate.py` CLI.
  - `core/` — pure XP, streak, mastery rules.
  - `db/` — SQLAlchemy models/session helpers (SQLite at `data/de-academy.db`).
  - `schemas/` — Pydantic request/response models.
  - `services/` — runners (`runner.py`, `sql_runner.py`, `pyspark_runner.py`),
    grading/redaction, progress, tutor, interview, providers.
- `content/` — source-of-truth content tree:
  - `tracks/<slug>.yaml` — python, sql, pyspark, concepts tracks + topics.
  - `questions/<track>/<slug>/` — `meta.yaml`, `statement.md`, `approach.md`,
    `hints.yaml`, `starter.*`, `reference.*`, `tests.yaml` (or
    `visible_test.py` + `hidden_test.py`).
  - `quizzes/<bank>.yaml` — MCQ banks (graded client-side, no DB writes);
  `databricks-associate.yaml` and `databricks-professional.yaml` are generated
  by `scripts/convert_databricks_quizzes.py` (`make convert-quizzes`), with
  community-recall attribution and raw scraped JSON kept outside this repo.
- `scrap_data/leetcode/` — gitignored raw LeetCode dump written by
  `make fetch-leetcode` (`app.services.leetcode_sync`); normalized rows live in
  the local SQLite `leetcode_questions` table.
- `frontend/src/` — React + TypeScript app: Dashboard, Tracks, Question
  workspace, Study (conceptual), Quiz, Interview, LeetCode Bank (`/leetcode`,
  `/leetcode/:slug`), shared editor/results/tutor.
- `backend/tests/`, `frontend/src/**/*.test.tsx` — test suites.

## Execution engines and limits

Student submissions never execute in the FastAPI process; each submission runs
in an isolated subprocess with POSIX limits and a wall timeout.

| Engine | Runtime | Limits |
|---|---|---|
| Python | `python -I` harness, cases / operations / script modes | CPU 4 s, AS 512 MB, 64 fds, 1 MB fsize, wall 8 s |
| SQL | DuckDB in-memory per case, single SELECT statement only | CPU 8 s, DuckDB memory_limit 1024 MB, 64 fds, wall 15 s |
| PySpark | local[1] SparkSession, one JVM per submission | CPU 90 s, 1024 fds, wall 120 s; no RLIMIT_AS |

Notes: DuckDB 2.x aborts under a small `RLIMIT_AS` because of its virtual
memory reservations, so the SQL runner enforces `memory_limit=1024MB` inside
DuckDB instead. SQL rejects multiple statements and non-SELECT statements with
`MultipleStatements` / `NoResultSet` errors. The Python harness redirects
stdout/stderr into 8 KB capped buffers for top-level module code and each case
(`stdout`/`stderr` on cases and responses); hidden case output is redacted.

## Content format rules

- All coding questions: exactly 4 hints (levels 1–4; level 5 returns the
  reference solution), non-empty starter and reference, ≥2 visible and ≥4
  hidden cases/tests.
- Python: exactly one mode — `cases`, `operations` (first op is
  `[ClassName, *args]`, first expected is `null`, expected length equals ops
  length), or script mode (`visible_test.py` + `hidden_test.py` using injected
  `solution` module).
- SQL: `tests.yaml` has `schema` DDL+seed and `cases` with expected rows as
  lists; `order_matters` defaults false.
- PySpark: `tests.yaml` has global `tables` fixtures (`schema`, `rows`) and
  `cases` with `call` args referencing tables/scalars; hidden cases needing
  alternate fixtures use uniquely named tables.
- Conceptual: `meta.yaml`, `statement.md`, `answer.md` only; no engine,
  starter/reference, hints, or tests.
- `load_content` validates content structure at startup; `make
  validate-content` additionally runs every reference solution through the
  production runners (49 currently).

## Domain rules

- Hints are strictly sequential 1→4; level 5 returns the reference code.
  Re-requesting an already revealed level is idempotent.
- XP is awarded only on the first passing `submit` of a coding question, using
  the highest hint level revealed since the previous pass (`core/xp.py`).
  `run` records an attempt and streak day but never awards XP or mastery.
- Mastery is best-solve-ever; an independent re-solve (no new hints)
  upgrades `solved_with_hints` to `mastered`.
- Streak day = any local day with a coding attempt or a concept review.
- Conceptual reviews write only `concept_reviews` (no XP, no attempts);
  quizzes write nothing and grade in the browser.
- Hidden inputs, expected/actual values, hidden error messages/tracebacks, and
  hidden case `stdout`/`stderr` never leave the server (redacted in API, tutor
  context, and interview prompts). Visible cases may include trimmed
  tracebacks and capped output.
- Approach notes unlock after a passing submit or hint level 5.
- Code auto-save (`PUT /api/questions/{slug}/code`) writes only `code_drafts`
  and never records an attempt, XP, streak, or mastery change. Reopening a
  coding question restores the draft first, then the last attempt code;
  recording a run/submit clears the draft so the latest executed code wins.

## Local-only safety

- `make start` (and `make dev-backend` / `make dev-frontend`) binds to
  `0.0.0.0` so the app is reachable from your local network (for example
  `http://<lan-ip>:5180` on a phone). The app has no authentication — use it
  only on a trusted LAN and do not expose the ports to the internet. For
  localhost-only binding set `DE_BACKEND_HOST=127.0.0.1 DE_FRONTEND_HOST=127.0.0.1`
  before `make start`.
- SQLite lives in `data/de-academy.db`; `data/`, `.env`, and `scrap_data/`
  are gitignored. Secrets come only from environment/gitignored `.env`.
- The core app works offline with no LLM configured. Tutor/interview endpoints
  return 503 when the provider is disabled; interview reports fall back to run
  facts.

## LeetCode Bank (personal, local, one-time fetch)

- Run `make fetch-leetcode` once (optionally `-- --catalog-only` via the sync
  module) with `LEETCODE_SESSION` and `LEETCODE_CSRF_TOKEN` in the gitignored
  `de_academy/.env`. Without the cookie the public catalog is fetched and
  `user_status` stays null.
- The script is manual only — there is no scheduler or background sync.
  Re-running upserts by slug.
- Fetched questions are for personal local study and are attributed to
  LeetCode with outbound links to `https://leetcode.com/problems/<slug>/`;
  they are not presented as original or official content. Premium questions
  are catalog-only (`paid_only=true`, no statement); bank items are not
  gradable in-app.
- Cookies are read from environment/`.env` only by the fetch script; they are
  never written to SQLite, raw dumps, logs, or API responses. Fetched HTML is
  converted through the allowlist HTML→Markdown converter (scripts/styles are
  dropped, event handlers/images are not rendered as HTML) before reaching the
  UI.
