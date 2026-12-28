# DE Academy Content Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the seed content bank on top of the Foundation plan: author the 29 remaining coding Python questions (items 7–37 from `study_DE_interviews/questions/python.md`), add the conceptual question bank (30 questions), and convert the scraped Databricks certification MCQs into committed quiz banks.

**Architecture:** Content-only work against the Foundation content schema and runners (`content/questions/<track>/<slug>/`, `content/quizzes/<bank>.yaml`), validated by `make validate-content` and content tests. No application-code changes except a one-time conversion script and test updates.

**Tech Stack:** YAML/Markdown content, Python stdlib references, project runners (`PythonRunner`, `SqlRunner`, `PySparkRunner`), pytest.

**Spec:** `docs/superpowers/specs/2026-12-28-de-academy-design.md`

## Global Constraints

- Requires the Foundation plan complete (20 code-backed questions migrated: 8 Python, 6 SQL, 6 PySpark; `make validate-content` passes).
- Coding question rules: exactly 4 hints (1–4; level 5 returns reference); ≥2 visible and ≥4 hidden cases/tests; reference passes all via production runner; code ≤ 64 KiB.
- Python script mode: content supplies `visible_test.py` and `hidden_test.py`; scripts use injected `solution` module (also importable as `import solution`); hidden script contents and failures never reach the client.
- Python operations mode: first op is `[ClassName, *args]`; first expected is `null`; expected length equals ops length.
- All content is original or adapted from the student's own `study_DE_interviews` files; Databricks cert items are attributed `community-recall`, not official.
- Raw scraped JSON stays in `study_DE_interviews/scrap_data/`; only converted, attributed YAML is committed. No cookies/secrets in content or tests.
- Every hidden test must vary inputs enough that hardcoding a visible answer fails.

## Review Focus

1. Script-mode tests that hang or depend on wall-clock timing — sleep/concurrency questions must inject fake clocks/queues or small deterministic bounds so `make validate-content` finishes reliably (pinned in Tasks 1–3).
2. Nondeterministic reference outputs — every coding question defines deterministic ordering or unordered comparison and its reference returns the pinned shape (Tasks 1–6 via `make validate-content` and content tests).
3. HTML/Markdown conversion safety in the cert quiz script — script/style/unsafe markup stripped, referral tracking params removed, broken options/correct letters skipped and reported instead of emitted (Task 5).
4. Missing or mis-mapped question coverage — a coverage test maps all 39 Python, 6 SQL, and 6 PySpark list items to content slugs so nothing silently drops (Task 6).
5. Conceptual answer leaks via wrong metadata — conceptual folders must not carry starter/reference/hints/tests, and `answer.md` is the only answer source (Task 4, asserted by `load_content` + content tests).

---

### Task 1: Python questions 7–15 (script-heavy: retry, context managers, streams, queues, limiter, pool, batching, pagination, k-way merge)

**Files:**
- Modify: `content/tracks/python.yaml` (ensure topics `pipelines-and-design`, `streams-and-files`, `concurrency` cover these)
- Create: `content/questions/python/<slug>/` for:
  - `retry-decorator` (item 7; script mode; decorator with exponential backoff + jitter; tests patch `solution.time.sleep`; deterministic jitter via injectable `random.Random`)
  - `db-context-manager` (item 8; script mode; context manager opens/closes sqlite connection in a temp file, verifies close/rollback on exception)
  - `streaming-file-pipeline` (item 9; script mode; chained generators over a generated temp file, asserts laziness by counting reads)
  - `producer-consumer-queue` (item 10; script mode; bounded `queue.Queue`, workers join, asserts all records processed once)
  - `token-bucket-limiter` (item 11; script mode; injectable clock callable, asserts allow/deny at timestamps)
  - `connection-pool` (item 12; script mode; bounded pool `acquire/release`, health check replaces broken connection, max in-use ≤ size)
  - `chunked-batches` (item 13; script mode; generator yields fixed-size chunks lazily over an iterator that raises if over-consumed)
  - `paginated-api-generator` (item 14; script mode; fake `fetch_page(page)` yields items until empty page; asserts each item yielded once and stop on empty)
  - `merge-k-sorted-files` (item 15; script mode; writes 3 temp sorted files, `heapq`-based merge function takes file paths and yields lines; asserts sorted merged output)
- Modify: `backend/tests/test_content_real.py` (Python coding count 17)

**Interfaces:**
- Each folder: `meta.yaml` (`track: python`, `type: coding`, `engine: python`, `difficulty`, `estimated_minutes`, `function_name` optional in script mode, complexity fields), `statement.md` (exact API/signature the test scripts import, constraints, determinism), `approach.md` (from `python/python-questions.md` section), 4-hint `hints.yaml`, `starter.py`, `reference.py`, `visible_test.py`, `hidden_test.py`.
- Test scripts finish in well under 1 s each: never call real network or sleep > 0.05 s; patch `time.sleep` / use fake clocks.

- [ ] **Step 1: Update `test_content_real.py`** to expect Python coding count 17 and the 9 new slugs with `visible_test_script`/`hidden_test_script` set and no `tests.yaml`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Author the 9 folders** (statement API first, then reference, visible/hidden scripts, hints, approach, starter), reusing the written answers in `python/python-questions.md`.
- [ ] **Step 4: Verify** — `make validate-content` → Expected: `validated 29 reference solutions`; `cd backend && .venv/bin/pytest tests/test_content_real.py tests/test_runner.py -q` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "content: author Python questions 7-15"`

---

### Task 2: Python questions 16–24 (large-data joins, logs, dedup, sessionization, time series, schema, moving average)

**Files:**
- Create: `content/questions/python/<slug>/` for:
  - `chunked-join` (item 16; script mode; hash-join vs sort-merge on two temp datasets larger than a chunk size; `join_datasets(left_path, right_path, key, chunk_size)` returns sorted joined rows)
  - `word-frequency-bounded` (item 17; cases mode; `word_counts(lines: list[str]) -> dict[str, int]`, lowercase + punctuation rules pinned in statement)
  - `top-k-ips` (item 18; cases mode; `top_k_ips(lines: list[str], k: int) -> list[list]` returns `[[ip, count], ...]` count desc, ip asc)
  - `dedupe-latest-record` (item 19; cases mode; `dedupe_latest(records: list[dict], key: str, ts_field: str) -> list[dict]` kept rows sorted by key)
  - `sessionize-events` (item 20; cases mode; `sessionize(events: list[list], gap_seconds: int) -> list[list]` input `[user_id, iso_ts]`, output `[user_id, session_no, start_iso, end_iso, event_count]` sorted by user, start)
  - `fill-missing-timestamps` (item 21; cases mode; `fill_timestamps(points: list[list], step_seconds: int) -> list[list]` forward-filled `[iso_ts, value]` at fixed step; leading/trailing fill rules pinned)
  - `flatten-json-records` (item 22; cases mode; `flatten_records(records: list[dict]) -> list[dict]` dotted keys; list-of-scalars kept as leaf; empty dict/list rules pinned)
  - `validate-records-schema` (item 23; cases mode; `validate_records(records: list[dict], schema: dict) -> dict` returns `{"valid": [...], "errors": [{"index": int, "reasons": [str, ...]}]}` with reason strings pinned in statement)
  - `moving-average-stream` (item 24; cases mode; `moving_average(values: list[float], window: int) -> list[float | None]` aligned to input, rounded to 6 decimals)
- Modify: `backend/tests/test_content_real.py` (Python coding count 26)

**Interfaces:** cases mode uses Foundation `TestCase` (`args`, `expected`, `visible`); hidden cases include edge cases (empty input, ties, larger datasets).

- [ ] **Step 1: Update `test_content_real.py`** (count 26 + 9 new slugs).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Author the 9 folders**; statements pin input/output formats and tie-breaking; references adapted from `python/python-questions.md`; hidden cases vary sizes and edge cases.
- [ ] **Step 4: Verify** — `make validate-content` → Expected: `validated 38 reference solutions`; `cd backend && .venv/bin/pytest tests/test_content_real.py -q` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "content: author Python questions 16-24"`

---

### Task 3: Python questions 26–31 and 33–37 (asyncio, diffs, as-of join, sweep line, DAG, intervals, streaks, hit counter, group-by, percentile, circuit breaker)

**Files:**
- Create: `content/questions/python/<slug>/` for:
  - `asyncio-batch-fetcher` (item 26; script mode; bounded semaphore, retry with backoff, `asyncio.TaskGroup`; fake async fetch injected; asserts max concurrency and retry count)
  - `snapshot-diff` (item 27; cases mode; `diff_snapshots(old: list[dict], new: list[dict], key: str) -> dict` returns `{"inserted": [...], "deleted": [...], "updated": [...]}` sorted by key)
  - `as-of-join` (item 28; cases mode; `as_of_join(left: list[dict], right: list[dict], tolerance_seconds: int) -> list[dict]`; statement pins nearest-preceding match, tie rule, no-match key value `null`)
  - `max-concurrent-sessions` (item 29; cases mode; `max_concurrent(intervals: list[list]) -> int` with half-open `[start, end)` and end-before-start tie ordering)
  - `dependency-dag-toposort` (item 30; cases mode; `topo_sort(nodes: list[str], edges: list[list[str]]) -> list[str] | None`; lexicographically smallest Kahn order; `None` on cycle/unknown node)
  - `merge-intervals-per-key` (item 31; cases mode; `merge_intervals(spans: list[list]) -> list[list]` input `[key, start, end]`, touching intervals merge, output sorted)
  - `streak-detection` (item 33; cases mode; `longest_streak(dates: list[str]) -> int` ISO dates, duplicates ignored)
  - `windowed-hit-counter` (item 34; operations mode; class `HitCounter(window_seconds)` with `hit(timestamp) -> None`, `count(timestamp) -> int` using caller-supplied timestamps, deque eviction inside window)
  - `group-by-reshape` (item 35; cases mode; `group_aggregate(rows: list[dict], keys: list[str]) -> list[dict]` returns `[{"key": {..}, "count": int, "total": float}]` sorted by key tuple; coercion rules pinned)
  - `percentile-sorted` (item 36; cases mode; `quantile(sorted_values: list[float], q: float) -> float`; statement pins linear-interpolation definition)
  - `circuit-breaker` (item 37; script mode; class with closed/open/half-open states, injectable clock; script drives state transitions)
- Modify: `backend/tests/test_content_real.py` (Python coding count 37)

**Interfaces:**
- `windowed-hit-counter` uses operations mode with class name `HitCounter` in `meta.function_name`; every op is a method call; `hit` returns `None`; timestamps are integer seconds.
- Items 25 and 32 are conceptual (Task 4), not coding.

- [ ] **Step 1: Update `test_content_real.py`** (count 37 + 11 new slugs).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Author the 11 folders** per conventions; script-mode tests use fake clocks/injected async fetch and finish quickly.
- [ ] **Step 4: Verify** — `make validate-content` → Expected: `validated 49 reference solutions`; `cd backend && .venv/bin/pytest tests/test_content_real.py -q` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "content: author Python questions 26-37"`

---

### Task 4: Conceptual question bank (Python semantics + delivery semantics + SQL regex)

**Files:**
- Modify: `content/tracks/python.yaml` (append topic `python-semantics`: title `Python Semantics`, description `Language mechanics and production judgment`)
- Create: `content/questions/python/<slug>/` (each with `meta.yaml` `type: conceptual`, `track: python`, topic, difficulty, estimated_minutes, tags; `statement.md` prompt; `answer.md` model answer; optional `source:`) for:
  - 28 items from `study_DE_interviews/python/study-guide-python.md` sections 1–28, slugs:
    `mutable-default-arguments`, `shallow-vs-deep-copy`, `identity-vs-equality-hashable`, `late-binding-closures`, `gil-threading-multiprocessing-asyncio`, `unpickling-vs-json`, `iterable-vs-iterator`, `generators-lazy-pipelines`, `decorators`, `context-managers`, `args-kwargs`, `eafp-vs-lbyl`, `functools-essentials`, `itertools-streaming`, `collections-essentials`, `slots`, `descriptors-property`, `mro-multiple-inheritance`, `memory-management-gc`, `type-hints-protocol`, `free-threaded-cpython`, `asyncio-deep-dive`, `dataclasses-vs-pydantic`, `modern-syntax`, `production-error-handling`, `profiling-leak-hunting`, `dunder-mechanics`, `pandas-judgment-calls`
  - `delivery-semantics-idempotency` (from `questions/python.md` item 25 / `python-questions.md` §25; topic `pipelines-and-design`)
  - `sql-table-name-regex` (from `questions/python.md` item 32 / `python-questions.md` §32; topic `pipelines-and-design`)
- Modify: `backend/tests/test_content_real.py` (Python conceptual count 30; total Python questions 67; total questions 79)

**Interfaces:**
- `meta.yaml` has `type: conceptual`, no `engine`/`function_name`/`parameters`, empty hints; `answer.md` carries the full written answer (Markdown, code blocks preserved); `statement.md` is the interview prompt (open-ended, no answer text).
- Topics: `python-semantics` for language mechanics; `concurrency` for GIL/free-threaded/asyncio items; `streams-and-files` for generators/itertools items — each must exist in `content/tracks/python.yaml`.

- [ ] **Step 1: Update `test_content_real.py`** (conceptual count 30, slug presence, `answer.md` non-empty, no hints/starter/reference).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Author the 30 conceptual folders** by splitting each section of `study-guide-python.md` and `python-questions.md` (§25, §32) into prompt + answer; keep code examples in `answer.md`.
- [ ] **Step 4: Verify** — `cd backend && .venv/bin/pytest tests/test_content_real.py tests/test_api_questions.py tests/test_api_catalog.py -q` → pass; `make validate-content` → still `validated 49 reference solutions`.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "content: add conceptual Python question bank"`

---

### Task 5: Convert Databricks certification MCQs into quiz banks

**Files:**
- Create: `scripts/convert_databricks_quizzes.py`
- Create (generated): `content/quizzes/databricks-associate.yaml`, `content/quizzes/databricks-professional.yaml`
- Test: `backend/tests/test_quiz_conversion.py`; modify `backend/tests/test_content_real.py` (both banks exist, track `concepts`, items ≥ 200 / ≥ 260, every item `community_recall: true` with source attribution)

**Interfaces:**
- Input files: `../study_DE_interviews/scrap_data/databricks_associeted_certification_questions_{1..4}.json` → bank `databricks-associate`; `databricks_professional_certification_questions_{1..5}.json` → bank `databricks-professional`.
- Record fields consumed: `id`, `question_plain`, `prompt.question`, `prompt.answers` (HTML per option), `correct_response` (letters, e.g. `["d"]` or `["a","b"]`), `prompt.explanation`, `prompt.links`, `section`.
- Conversion rules:
  - Dedupe by normalized `question_plain` (lowercase, collapse whitespace), keeping first occurrence → expect exactly 202 associate / 262 professional items.
  - `id` = `assoc-<id>` / `prof-<id>`; `prompt` = HTML→Markdown of `prompt.question` plus `References:` list from `prompt.links`; `options` from `prompt.answers`; `correct` set from letter indices; `multi = len(correct_response) > 1`; `explanation` = HTML→Markdown; `source = {name: "databricks-certification-practice", ref: "<source-file-stem>:<id>", url: null, attribution: "Community-recalled Databricks certification practice question; not official Databricks content."}`; `community_recall = true`.
  - HTML→Markdown (stdlib `html.parser`; allowlist tags: `p`, `br`, `ul`, `ol`, `li`, `strong`, `b`, `em`, `i`, `code`, `pre`, `a`, `table/tr/th/td`, `h1`–`h4`; drop `script`/`style` and their contents; strip unknown tags keeping text; escape Markdown-special text minimally; convert links to `[text](url)`).
  - Cleanup: drop paragraphs starting with `Study materials from our exam preparation course` and any list whose links are all `udemy.com`; strip query param `referralCode` from URLs; collapse >2 blank lines.
  - Skip and report items with missing `question_plain`, <2 options, empty/invalid `correct_response`, or letter index out of range; do not fail the whole run.
  - Output YAML bank: `slug`, `title`, `track: concepts`, `description` (community-recalled, unofficial), `items`.
- Makefile target `convert-quizzes`: `cd backend && .venv/bin/python ../scripts/convert_databricks_quizzes.py` (script resolves repo root from `__file__`).

- [ ] **Step 1: Write `test_quiz_conversion.py`** covering: dedupe by normalized question (2 identical questions → 1 item), single vs multi `correct_response`, HTML→Markdown for code/list/table/link, promo paragraph + udemy list removed and `referralCode` stripped, invalid item skipped and reported.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement the script and generate both YAML files** (`make convert-quizzes`); inspect counts (202/262) and confirm no `referralCode` or Udemy promo remains.
- [ ] **Step 4: Verify** — `cd backend && .venv/bin/pytest tests/test_quiz_conversion.py tests/test_content_real.py tests/test_api_quiz.py -q` → pass; rerun `make convert-quizzes` → identical files.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "content: convert Databricks cert MCQs into quiz banks"`

---

### Task 6: Coverage audit and final content verification

**Files:**
- Create: `backend/tests/test_content_coverage.py` (explicit `ITEM_TO_SLUG` map for all 51 list items in `study_DE_interviews/questions/{python,sql,pyspark}.md`; constants defined in the test, not read from the sibling repo at runtime)
- Modify: `README.md`, `CLAUDE.md` (final counts: 49 coding references — 37 Python, 6 SQL, 6 PySpark; 30 conceptual; 2 quiz banks)

- [ ] **Step 1: Write the coverage test** mapping 39 Python (37 coding slugs from Foundation + Tasks 1–3, 2 conceptual slugs from Task 4), 6 SQL, 6 PySpark items; assert every mapped slug exists in `load_content(ROOT/"content")` and counts match.
- [ ] **Step 2: Verify everything** — `make validate-content` → Expected: `validated 49 reference solutions`; `make check` → Expected: all backend and frontend checks pass.
- [ ] **Step 3: Update docs** with final counts and content layout.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "test: add content coverage audit and update docs"`

