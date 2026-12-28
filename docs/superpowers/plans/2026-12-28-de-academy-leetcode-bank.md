# DE Academy LeetCode Bank Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the one-time, authenticated LeetCode extraction and the local "LeetCode Bank" (SQL/database + pandas catalog with the student's solved status, study-plan membership, and fetched statements where accessible), browsable in-app with attribution and outbound links.

**Architecture:** A GraphQL client (`leetcode_fetch.py`) calls LeetCode with the student's session cookie from the gitignored `.env`; a manual CLI (`make fetch-leetcode`) upserts normalized catalog rows and Markdown-converted statements into SQLite (`leetcode_questions`) and dumps raw JSON into gitignored `scrap_data/leetcode/`. FastAPI exposes list/detail endpoints; a new frontend page lists/filters and shows statements. No scheduler, no background jobs.

**Tech Stack:** httpx (MockTransport in tests), stdlib `html.parser` HTML→Markdown converter, SQLAlchemy 2 + SQLite, FastAPI, React + TanStack Query + react-markdown.

**Spec:** `docs/superpowers/specs/2026-12-28-de-academy-design.md`

## Global Constraints

- Requires the Foundation plan complete. Account has **no Premium**: premium questions are catalog-only (`paid_only=true`, `has_statement=false`); no company/frequency fields expected.
- Cookie comes from `LEETCODE_SESSION` / `LEETCODE_CSRF_TOKEN` in gitignored `.env` (never pasted in chat, committed, logged, stored in the DB, or returned by any API response). Raw fetched data stays under gitignored `scrap_data/leetcode/`.
- One-time manual fetch only (`make fetch-leetcode`); re-running is an idempotent upsert. No scheduler.
- Fetched content is for the student's personal local use, attributed to LeetCode with an outbound link; never presented as original or official. Bank items are not auto-gradable.
- Untrusted fetched HTML is never rendered as HTML in the browser: convert with an allowlist HTML→Markdown converter; drop `script`/`style` and their contents, event handlers, and images.
- Network failures must be bounded (retries with backoff) and must not corrupt existing rows (transactional upsert).

## Review Focus

1. Cookie/CSRF leakage — never in DB rows, raw dumps, logs, exception messages, API responses, or test fixtures (pinned in Tasks 1, 2, 3, 4).
2. Untrusted HTML — `script`/`style` content, event-handler attributes, and remote images are dropped; tables/lists/code convert cleanly (Task 2).
3. Premium or failed statement fetches — item still imports with metadata, `has_statement=false`; UI shows metadata + outbound link; per-item failure never aborts the catalog sync (Tasks 2, 3, 5).
4. Rate limits / GraphQL errors — 429/5xx retried with capped backoff, GraphQL `errors` raises a clear `LeetCodeFetchError`, existing bank rows remain intact on failure (Tasks 2, 3).
5. Empty bank before first fetch — list API returns `{total: 0, items: []}` and the page shows a `make fetch-leetcode` hint instead of erroring (Tasks 4, 5).

---

### Task 1: Settings aliases and `leetcode_questions` model

**Files:**
- Modify: `backend/app/config.py`, `.env.example`
- Modify: `backend/app/db/models.py`
- Test: `backend/tests/test_config.py`, `backend/tests/test_db.py`

**Interfaces:**
- `Settings.leetcode_session: SecretStr | None` with `validation_alias=AliasChoices("LEETCODE_SESSION", "DE_LEETCODE_SESSION")`; `Settings.leetcode_csrf_token: SecretStr | None` with `validation_alias=AliasChoices("LEETCODE_CSRF_TOKEN", "DE_LEETCODE_CSRF_TOKEN")`; `Settings.leetcode_request_delay_s: float = 0.3`.
- ORM model `LeetCodeQuestion` (`__tablename__ = "leetcode_questions"`): `slug: str` PK, `frontend_id: int | None`, `title: str`, `difficulty: str`, `tags_json: str` (JSON list of `{name, slug}`), `ac_rate: float | None`, `paid_only: bool = False`, `study_plans_json: str = "[]"` (ordered plan slugs), `statement_markdown: str | None` (Text), `example_testcases: str | None` (Text), `user_status: str | None` (`"ac"|"notac"|"todo"`), `source_url: str`, `fetched_at: datetime`.
- `.env.example` documents `LEETCODE_SESSION`, `LEETCODE_CSRF_TOKEN` with empty/placeholder values.

- [ ] **Step 1: Write failing tests** — `test_config.py`: `Settings(LEETCODE_SESSION="s", LEETCODE_CSRF_TOKEN="c")` (via monkeypatch env) yields `SecretStr` values, `str(settings.leetcode_session)` hides the value; both unset → `None`. `test_db.py`: create tables on a temp DB, insert and read back a `LeetCodeQuestion`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** config aliases/field, model, `.env.example` lines.
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_config.py tests/test_db.py -q` — Expected: pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add leetcode settings aliases and question model"`

---

### Task 2: HTML→Markdown converter and LeetCode GraphQL client

**Files:**
- Create: `backend/app/services/html_markdown.py`
- Create: `backend/app/services/leetcode_fetch.py`
- Create: `backend/tests/fixtures/leetcode/*.json` (sanitized captured responses; no cookies)
- Test: `backend/tests/test_html_markdown.py`, `backend/tests/test_leetcode_fetch.py`

**Interfaces:**
- `html_to_markdown(html: str) -> str` in `html_markdown.py`. Allowlist tags: `p`, `br`, `ul`, `ol`, `li`, `strong`, `b`, `em`, `i`, `code`, `pre`, `a`, `h1`–`h4`, `table`, `thead`, `tbody`, `tr`, `th`, `td`. `script`/`style` dropped with contents; `img` replaced by its `alt` text; other tags stripped keeping text; entities decoded; `pre`→fenced code block; tables→GFM pipe tables (escape `|`, flatten cell newlines to spaces); links→`[text](url)`; collapse >2 blank lines and trim.
- In `leetcode_fetch.py`:
  - `@dataclass(frozen=True) class LeetCodeCatalogItem(frontend_id: int | None, title: str, slug: str, difficulty: str, tags: list[dict[str, str]], ac_rate: float | None, paid_only: bool, study_plans: list[str], user_status: str | None)`
  - `@dataclass(frozen=True) class LeetCodeStatement(markdown: str, example_testcases: str | None)`
  - `class LeetCodeFetchError(Exception)`
  - `class LeetCodeClient`: `__init__(self, session_cookie: str | None = None, csrf_token: str | None = None, *, transport: httpx.AsyncBaseTransport | None = None, base_url: str = "https://leetcode.com", delay_s: float = 0.3, max_retries: int = 3)`; `@classmethod def from_settings(cls, settings: Settings, *, transport=None) -> "LeetCodeClient"`; property `authenticated -> bool`; `async def fetch_catalog() -> list[LeetCodeCatalogItem]` (tags `database` and `pandas`, paginated `problemsetQuestionList` limit 100, merge by slug, attach study plans `top-sql-50` and the pandas plan when available, sorted by `frontend_id` nulls last then title); `async def fetch_statement(slug: str) -> LeetCodeStatement | None` (returns `None` when paid-only or no content); `async def aclose()`.
  - Auth headers only when both cookie and csrf are set: `Cookie: LEETCODE_SESSION=<...>; csrftoken=<...>`, `x-csrftoken: <csrf>`. Unauthenticated client sends neither and requests the query variant without `status`. `status` parsed from `problemsetQuestionList` when authenticated.
  - Retry HTTP 429/5xx up to `max_retries` with backoff `0.5 * 2**attempt` (injectable sleep or monkeypatched in tests); GraphQL `errors` or exhausted retries raise `LeetCodeFetchError` whose message never includes cookie/header values. Sleep `delay_s` between consecutive requests.

- [ ] **Step 1: Probe live API with the student's cookie** (only if `de_academy/.env` is present; never print the cookie): capture real responses for `problemsetQuestionList`, study plan detail, and `question` into `backend/tests/fixtures/leetcode/` with all headers/cookies stripped. Pin exact GraphQL field names and study-plan slugs from the real responses (documented fallbacks: `questionFrontendId`, `titleSlug`, `studyPlanDetail(categorySlug)`); if `.env` is missing, use the field names in this task and ask the student to add `.env` before Task 6.
- [ ] **Step 2: Write failing tests**:
  - `test_html_markdown.py`: paragraphs/line breaks; bold/em/inline code/fenced pre; nested lists; link; GFM table from `<table>`; `script` and `style` contents removed; `img` becomes alt text; unknown tags keep text; entities decoded.
  - `test_leetcode_fetch.py` (httpx `MockTransport` + captured fixtures): authenticated requests include Cookie and `x-csrftoken`; unauthenticated requests omit both and still parse catalog; pagination requests two pages and merges; same slug under both tags yields one item; `study_plans` populated from plan response when available; `fetch_statement` returns converted Markdown and `example_testcases`; paid-only returns `None`; GraphQL `errors` raises `LeetCodeFetchError` whose `str(exc)` does not contain the cookie value; HTTP 429 retried then succeeds.
- [ ] **Step 3: Run** — Expected: FAIL.
- [ ] **Step 4: Implement `html_markdown.py` and `leetcode_fetch.py`.**
- [ ] **Step 5: Run tests** — `cd backend && .venv/bin/pytest tests/test_html_markdown.py tests/test_leetcode_fetch.py -q` — Expected: pass.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: add LeetCode GraphQL client and safe HTML-to-Markdown conversion"`

---

### Task 3: Bank persistence, filters, and the one-time fetch CLI

**Files:**
- Create: `backend/app/services/leetcode_bank.py`, `backend/app/services/leetcode_sync.py`
- Modify: `Makefile` (add `fetch-leetcode`)
- Test: `backend/tests/test_leetcode_bank.py`, `backend/tests/test_leetcode_sync.py`

**Interfaces:**
- In `leetcode_bank.py`:
  - `@dataclass(frozen=True) class LeetCodeFilters(q: str | None = None, difficulty: str | None = None, tag: str | None = None, plan: str | None = None, status: str | None = None, has_statement: bool | None = None, limit: int = 100, offset: int = 0)`
  - `@dataclass(frozen=True) class LeetCodeQuestionRow(slug, frontend_id, title, difficulty, tags, ac_rate, paid_only, study_plans, statement_markdown, example_testcases, user_status, source_url, fetched_at)`
  - `class LeetCodeBank`: `__init__(self, session_factory)`; `async upsert_many(rows: Sequence[LeetCodeQuestionRow]) -> int` (one transaction, upsert by slug); `async list_questions(filters: LeetCodeFilters) -> tuple[int, list[LeetCodeQuestionRow]]` (total before pagination); `async get_question(slug: str) -> LeetCodeQuestionRow | None`; `async count() -> int`.
  - Filter semantics: `q` case-insensitive substring on `title` or `slug`; `difficulty` exact (lowercase); `tag` matches any tag slug; `plan` matches any study plan slug; `status` exact (`ac|notac|todo`); `has_statement` true → `statement_markdown IS NOT NULL`; results ordered by `frontend_id` nulls last, then `title`.
- In `leetcode_sync.py`:
  - `@dataclass(frozen=True) class SyncSummary(catalog_count: int, statements_fetched: int, statements_failed: int, premium_skipped: int, duration_s: float, raw_dump_path: str)`
  - `async def sync(settings: Settings, client: LeetCodeClient | None = None, *, fetch_statements: bool = True) -> SyncSummary`
  - Flow: create tables if needed; `fetch_catalog()`; for each non-premium item fetch statement (tolerating per-item `LeetCodeFetchError` → count as failed, continue; None → premium/no-content); write raw dump JSON (`catalog` + `statements`, no credentials) to `settings.leetcode_data_dir / "catalog.json"` (mkdir parents); `upsert_many` all rows (premium items and failed statements keep `statement_markdown=None`); no partial commit on catalog fetch failure.
  - `main()` (argparse: `--catalog-only`): build `Settings` + `LeetCodeClient.from_settings`; print summary lines; on `LeetCodeFetchError` print an actionable error (mention `.env` `LEETCODE_SESSION`/`LEETCODE_CSRF_TOKEN` if unauthenticated/missing) to stderr and exit 1.
  - Makefile: `fetch-leetcode: cd backend && .venv/bin/python -m app.services.leetcode_sync`.

- [ ] **Step 1: Write failing tests**:
  - `test_leetcode_bank.py`: upsert is idempotent (same slug twice → one row, updated fields); list filters (`q` substring, difficulty, tag, plan, status, has_statement); pagination (`limit`/`offset` and `total`).
  - `test_leetcode_sync.py` (fake client, temp DB + tmp `leetcode_data_dir`): 3 items (one premium, one statement success, one statement raises `LeetCodeFetchError`) → `catalog_count == 3`, `statements_fetched == 1`, `statements_failed == 1`, `premium_skipped == 1`; raw dump written and contains no cookie value; re-running sync leaves 3 rows; catalog fetch raising `LeetCodeFetchError` leaves existing rows untouched and exits 1 from `main` (test via `pytest.raises(SystemExit)`); `caplog`/`capsys` output never contains the cookie value.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement bank + sync + Makefile target.**
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_leetcode_bank.py tests/test_leetcode_sync.py -q` — Expected: pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add LeetCode bank persistence and one-time fetch CLI"`

---

### Task 4: LeetCode Bank API

**Files:**
- Create: `backend/app/api/leetcode.py`, `backend/app/schemas/leetcode.py`
- Modify: `backend/app/main.py` (include router; wire `app.state.leetcode_bank = LeetCodeBank(app.state.session_factory)`)
- Test: `backend/tests/test_api_leetcode.py`

**Interfaces:**
- `GET /api/leetcode/questions` query params `q`, `difficulty`, `tag`, `plan`, `status`, `has_statement` (bool), `limit` (`Field(default=100, ge=1, le=200)`), `offset` (`ge=0`) → `LeetCodeListOut{total:int, items:list[LeetCodeSummaryOut], attribution:str}` where `LeetCodeSummaryOut{slug,frontend_id,title,difficulty,tags:list[{name,slug}],ac_rate,paid_only,study_plans:list[str],user_status,has_statement:bool,source_url}` and `attribution = "Fetched from LeetCode for personal study use; not original content."`
- `GET /api/leetcode/questions/{slug}` → `LeetCodeDetailOut` (all summary fields + `statement_markdown: str|None`, `example_testcases: str|None`, `fetched_at: datetime`); 404 unknown slug.
- Empty bank → `{"total": 0, "items": [], "attribution": ...}` with status 200.
- Responses never include cookie/token values.

- [ ] **Step 1: Write failing tests** `test_api_leetcode.py`: empty bank returns total 0; seed rows via `LeetCodeBank` with app state session factory, then test `q`/difficulty/tag/plan/status/has_statement filters and pagination; detail returns statement markdown; paid-only row has `paid_only=true`, `has_statement=false`, `statement_markdown=null`; unknown slug 404; `limit=201` → 422; response JSON never contains a configured `LEETCODE_SESSION` value.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement router + schemas + main.py wiring.**
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_api_leetcode.py -q` — Expected: pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add LeetCode Bank API"`

---

### Task 5: Frontend LeetCode Bank page

**Files:**
- Create: `frontend/src/pages/LeetCodeBank.tsx` (list + detail switch), `frontend/src/components/leetcode/*.tsx` (`BankFilters`, `BankList`, `BankDetail`)
- Modify: `frontend/src/App.tsx` (routes `/leetcode`, `/leetcode/:slug`), `frontend/src/components/AppShell.tsx` (nav item `Bank`), `frontend/src/api/types.ts` (`LeetCodeSummary`, `LeetCodeList`, `LeetCodeDetail`), `frontend/src/hooks/queries.ts` (`useLeetCodeQuestions(filters)`, `useLeetCodeQuestion(slug)`)
- Test: `frontend/src/pages/LeetCodeBank.test.tsx`; update `AppShell.test.tsx`, `App.test.tsx`

**Interfaces:**
- List filters: search text (`q`), difficulty select (`any|easy|medium|hard`), status select (`any|ac|notac|todo`), plan select (`any|top-sql-50|...` from items' plans or fixed options), tag text input; changing any filter refetches with query params.
- List row: frontend id, title, difficulty badge, tag chips, acceptance %, user status, statement indicator, premium badge. Clicking opens `/leetcode/:slug`.
- Detail: back link, title, metadata, attribution text, outbound link to `https://leetcode.com/problems/<slug>/`; when `statement_markdown` is null show "No statement fetched (premium or not fetched). Open on LeetCode." + outbound link; otherwise render Markdown with `react-markdown` + `remark-gfm` and show `example_testcases` in a `<pre>` when present.
- Empty bank shows: "No LeetCode questions fetched yet. Run `make fetch-leetcode` with LEETCODE_SESSION and LEETCODE_CSRF_TOKEN in .env."

- [ ] **Step 1: Write failing tests**: list renders mocked items; changing difficulty select calls the hook with the new filter; detail renders statement markdown and outbound link; premium/detail-without-statement shows the notice + link; empty state shows fetch hint; `AppShell` nav contains `Bank`.
- [ ] **Step 2: Run** — `cd frontend && npm run test -- src/pages/LeetCodeBank.test.tsx src/components/AppShell.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement page, components, hooks, types, routes, nav.**
- [ ] **Step 4: Run** — `cd frontend && npm run test && npm run typecheck` — Expected: pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add LeetCode Bank page"`

---

### Task 6: Live one-time fetch verification and docs

**Files:**
- Modify: `README.md`, `CLAUDE.md` (document bank, `make fetch-leetcode`, `.env` variables, privacy/attribution rules)
- No committed fetched data.

- [ ] **Step 1: Confirm credentials** — `de_academy/.env` exists and defines `LEETCODE_SESSION` and `LEETCODE_CSRF_TOKEN` (if missing, ask the student to add them; never read/print/spawn values into output or chat).
- [ ] **Step 2: Run the fetch** — `make fetch-leetcode` — Expected: exit 0, summary prints catalog count > 0 (database + pandas questions), statements fetched > 0, premium skipped counted; `data/de-academy.db` has rows in `leetcode_questions`; `scrap_data/leetcode/catalog.json` created.
- [ ] **Step 3: Verify API end-to-end** — start `make dev-backend` briefly; `curl -s 'http://127.0.0.1:8010/api/leetcode/questions?limit=5'` returns `total > 0` with items; `curl -s http://127.0.0.1:8010/api/leetcode/questions/combine-two-tables` returns metadata and `statement_markdown` (if that slug was fetched as non-premium); stop the server you started.
- [ ] **Step 4: Verify repo hygiene** — `git status --short` shows no `.env` and no `scrap_data/` files; `make check` passes.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "docs: document LeetCode Bank and one-time fetch"`

