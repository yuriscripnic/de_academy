# CLAUDE.md — DE Academy

Private local training app: FastAPI backend + React/Vite frontend for data
engineering interview practice (Python, SQL/DuckDB, PySpark, concepts/MCQ).
Spec: `docs/superpowers/specs/2026-12-28-de-academy-design.md`.
Plans: `docs/superpowers/plans/2026-12-28-de-academy-foundation.md` (done),
`...content-migration.md`, `...leetcode-bank.md`.

## Commands

- `make install` — `cd backend && uv sync` and `cd frontend && npm install`.
- `make setup-jre` — ensure Java 17 in `backend/.tools/` (copies from
  `../study_DE_interviews/.tools/` or downloads Temurin 17).
- `make dev-backend` — uvicorn `app.main:app` on `127.0.0.1:8010`.
- `make dev-frontend` — Vite on `127.0.0.1:5180`, proxies `/api` to 8010.
- `make test`, `make check` (ruff, mypy app, pytest, oxlint, tsc, vitest),
  `make validate-content`, `make convert-quizzes`, `make build`.
- In this environment `uv run ...` can exit 120 silently: after `uv sync` run
  `backend/.venv/bin/...` directly.

## Architecture notes

- `backend/app/` — `api/` routers, `content/` schema+registry+validate,
  `core/` pure XP/streak/mastery rules, `db/` SQLAlchemy models, `schemas/`
  Pydantic models, `services/` runners/grading/progress/tutor/interview.
- Content is files under `content/`: `tracks/<slug>.yaml`,
  `questions/<track>/<slug>/` (meta.yaml, statement.md, approach.md,
  hints.yaml, starter.*, reference.*, tests.yaml or visible/hidden test
  scripts), `quizzes/<bank>.yaml`. Final counts: 49 coding (37 Python, 6 SQL,
  6 PySpark), 30 conceptual, 2 Databricks quiz banks (201 + 261 items).
  `scripts/convert_databricks_quizzes.py` converts the scraped JSON; raw data
  stays in `../study_DE_interviews/scrap_data/`.
- Frontend pages: Dashboard `/`, Tracks `/tracks` + `/tracks/:track`,
  Question `/questions/:slug`, Study `/study/:slug`, Quiz `/quiz` +
  `/quiz/:bank`, Interview `/interview` + `/interview/:interviewId`,
  LeetCode Bank `/leetcode` + `/leetcode/:slug`.
- Runtime wiring: `create_app` lifespan loads `ContentRegistry`, creates
  SQLite engine/session_factory, `ProgressService(content, session_factory, tz)`,
  and `TutorProvider`; state lives on `app.state`.
- Runners: `PythonRunner` (cases/ops/script), `SqlRunner` (DuckDB),
  `PySparkRunner` (one local SparkSession per submission). Grading dispatches
  by `meta.engine`; `redact_for_client` strips hidden expected/actual/errors.
- LeetCode Bank: `services/html_markdown.py` (allowlist HTML→Markdown),
  `services/leetcode_fetch.py` (GraphQL client + retries + sanitized errors),
  `services/leetcode_bank.py` (filters/upsert), `services/leetcode_sync.py`
  (`make fetch-leetcode` CLI), `api/leetcode.py`, `LeetCodeQuestion` model;
  raw dump at `scrap_data/leetcode/catalog.json` (gitignored). Cookies come
  from `LEETCODE_SESSION`/`LEETCODE_CSRF_TOKEN` env/.env only and never reach
  DB/logs/API/raw dumps. Personal local-use attribution + outbound links;
  premium items are catalog-only.

## Gotchas / rulings already made

- SQL runner uses `LimitSpec(address_space_mb=None)` + DuckDB
  `memory_limit=1024MB` because DuckDB 2.x aborts under small `RLIMIT_AS`.
  Non-SELECT is detected via `duckdb.StatementType.SELECT` (2.x returns a
  description for DDL/DML).
- PySpark harness coerces JSON string fixture values for DATE/DECIMAL/TIMESTAMP
  columns; session timezone is UTC. `tests.yaml` tables map is global per
  question, so hidden alternate fixtures use unique table names.
- Spark `meta.parameters` lists args after implicit `spark`. Python script mode
  may omit `function_name`; cases/operations require it.
- Hidden case details never leave the server (API, tutor prompts, interview
  prompts). Conceptual answer appears only after reveal; approach only after
  pass or hint 5.
- Interview `finish` returns JSON `InterviewReportOut` (not SSE); interview
  start stores actual question track/difficulty.
- `App.tsx` has routes only; QueryClientProvider/BrowserRouter live in
  `main.tsx`.
- Frontend `useInterviewStream.finish` consumes JSON report and stores verdict.
- Live LeetCode fetch verified with the student's account: catalog uses
  `frontendQuestionId: questionFrontendId` / `paidOnly: isPaidOnly` aliases;
  database comes from `filters.tags=["database"]`, while pandas questions have
  empty topicTags and come from `categorySlug:"pandas"` (which also repeats the
  database rows; slug merge dedupes); study plans use
  `studyPlanV2Detail(planSlug:)` with slugs `top-sql-50` and
  `introduction-to-pandas`; authenticated null list `status` maps to `todo`.
  Tests cover the client with httpx MockTransport fixtures under
  `backend/tests/fixtures/leetcode/`.

## Testing

- Backend pytest runs all suites including PySpark runner tests (~35 s). Use
  `.venv/bin/pytest -q --ignore=tests/test_pyspark_runner.py` for a fast pass.
- `make validate-content` runs all references through production runners;
  currently `validated 49 reference solutions`.
- `backend/tests/test_content_coverage.py` maps all 39 Python / 6 SQL / 6
  PySpark list items from `study_DE_interviews/questions/*.md` to slugs.
- Frontend tests use vitest + Testing Library; `renderWithQuery` wraps
  QueryClientProvider + MemoryRouter.
- Full check: `make check` (expects all green; frontend lint has preexisting
  oxlint warnings only, no errors).
