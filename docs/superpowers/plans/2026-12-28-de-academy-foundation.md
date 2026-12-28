# DE Academy Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up DE Academy as a new local FastAPI + React app copied and pruned from `dsa_academy`, with DE tracks, three execution engines (Python, DuckDB SQL, local PySpark), the full study loop (XP/hints/tutor/interview/quiz), and the code-backed seed bank (8 Python, 6 SQL, 6 PySpark).

**Architecture:** Fork-and-prune copy of `dsa_academy` with a new domain model (tracks, questions of type `coding`/`conceptual`, quiz banks). Engine adapters run submissions in isolated subprocesses behind one `RunResult` contract; one grading layer builds engine cases and redacts hidden results.

**Tech Stack:** Python 3.12, FastAPI, SQLAlchemy 2 + SQLite, Pydantic v2, uv, duckdb, pyspark (local JVM via portable Temurin 17), React 19 + TS + Vite 8, CodeMirror 6, TanStack Query, Tailwind/shadcn, pytest/vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-de-academy-design.md`

## Global Constraints

- Single user, local only; backend `127.0.0.1:8010`, frontend `localhost:5180`, Vite proxy `/api` → `http://127.0.0.1:8010`.
- SQLite at `data/de-academy.db`; content at `content/`; env prefix `DE_`; secrets only from env / gitignored `.env`.
- Backend Python 3.12. In this environment `uv run ...` can exit 120 silently: run `.venv/bin/...` directly after `uv sync`. Frontend commands use `npm`.
- `make check` = ruff, mypy app, pytest, oxlint, tsc, vitest. `make validate-content` runs every content reference through the production runners.
- Coding question rules: code ≤ 64 KiB; exactly 4 hints (1–4; level 5 returns reference); ≥2 visible and ≥4 hidden cases/tests; reference passes all via production runner.
- Hidden inputs, expected/actual values, hidden error messages/tracebacks never leave the server (not in run responses, tutor, interview prompts); visible cases may include trimmed traceback.
- XP only on first passing `submit` of a coding question (hint multiplier in `core/xp.py`); mastery best-solve-ever (independent re-solve upgrades); later hints never change past awards.
- Streak = any local day with a coding attempt or concept review. Conceptual reviews award no XP; quizzes write no DB rows.
- No Playground code, tables, content, or tests; no DSA content.
- Student submissions never execute in the API process. Python limits: CPU 4 s, 512 MB AS, 64 fds, 1 MB fsize. SQL limits: CPU 8 s, 1024 MB AS. PySpark limits: CPU 90 s, no AS limit, 1024 fds, wall timeout 120 s.
- Never claim LeetCode/Databricks content is original or official.

## Review Focus

1. Hidden-test leakage across engines and Python script mode — hidden expected/actual/error text must never appear in API responses, tutor context, or interview prompts (pinned in Tasks 6, 9, 10).
2. SQL submission with multiple statements, non-SELECT, or DDL/DML such as `DROP TABLE` — rejected with a clear error, never executed against shared state and never crashing the runner (Task 4).
3. PySpark normalization and determinism — dates/decimals/None/row order normalize like expected; missing JRE yields an actionable runner error, not a 500 (Task 5).
4. Script-mode and operations-mode Python failures — import errors, constructor exceptions, infinite loops become per-case or fatal outcomes without hanging or killing the API (Task 3).
5. Conceptual answer leakage — `answer.md` absent from question detail and tutor prompt until revealed; approach notes absent until passed or hint level 5 (Tasks 9, 10).

---

### Task 1: Repo scaffold and base config

**Files:**
- Create: `.gitignore`, `.python-version` (`3.12`), `.env.example`, `Makefile`, `backend/pyproject.toml`, `backend/app/config.py`, `backend/app/main.py`, `backend/tests/conftest.py`, `backend/tests/test_config.py`, `backend/tests/test_health.py`
- Copy from `../dsa_academy/backend/app/`: `core/{__init__,xp,streaks,mastery}.py`, `db/{__init__,base,session}.py`, `services/{runner.py,harness_source.py,tutor_providers.py}`

**Interfaces:**
- Produces: `Settings` in `app/config.py` (env prefix `DE_`, env file `REPO_ROOT/.env`, fields: `app_version`, `db_path=REPO_ROOT/"data"/"de-academy.db"`, `content_dir=REPO_ROOT/"content"`, `frontend_dist`, `timezone`, `tutor_provider`, `tutor_model`, `openai_model`, `openai_base_url`, `openai_api_key` (validation alias `DE_OPENAI_API_KEY`/`OPENCODE_API_KEY`/`OPENAI_API_KEY`), `openai_extra_headers`, `tutor_max_context_tokens`, `cors_origin="http://localhost:5180"`, `runner_timeout_s=8.0`, `sql_runner_timeout_s=15.0`, `pyspark_timeout_s=120.0`, `anthropic_api_key`, `leetcode_session: SecretStr|None`, `leetcode_csrf_token: SecretStr|None`, `leetcode_data_dir=REPO_ROOT/"scrap_data"/"leetcode"`, property `tz`); `create_app(settings: Settings | None = None) -> FastAPI`; `GET /api/health` → `{"status": "ok"}`.

- [ ] **Step 1: Initialize the repo**

```bash
cd /home/yss/workspace/de_academy && git init
```

Write `.gitignore` covering `backend/.venv/`, `frontend/node_modules/`, `frontend/dist/`, `data/`, `.env`, `scrap_data/`, `backend/.tools/`, `__pycache__/`, `.pytest_cache/`, `.mypy_cache/`, `.ruff_cache/`. Write `.env.example` documenting `DE_TUTOR_PROVIDER`, `DE_OPENAI_API_KEY`, `OPENCODE_API_KEY`, `ANTHROPIC_API_KEY`, `LEETCODE_SESSION`, `LEETCODE_CSRF_TOKEN` (placeholder values only). Write `.python-version` = `3.12`.

- [ ] **Step 2: Copy reusable backend modules**

Copy the listed files from `../dsa_academy/backend/app/` preserving paths. Copy `../dsa_academy/backend/pyproject.toml` to `backend/pyproject.toml`, rename the project to `de-academy`, and add `duckdb>=1.1` and `pyspark>=4.0` to `dependencies`.

- [ ] **Step 3: Write Settings and the minimal app factory**

Write `backend/app/config.py` with the `Settings` fields above (copy `resolve_timezone` and `tz` logic from `dsa_academy`). Write `backend/app/main.py`: `create_app` creates engine + `init_db` in lifespan, sets `CORS` for `settings.cors_origin`, registers `GET /api/health` returning `{"status": "ok"}`, title `"DE Academy"`.

- [ ] **Step 4: Write Makefile and the scaffold tests**

`Makefile` targets: `install` (`cd backend && uv sync`; frontend line added in Task 11), `dev-backend` (`cd backend && .venv/bin/uvicorn app.main:app --reload --port 8010 --host 127.0.0.1`), `test` (backend pytest), `check` (ruff, mypy app, pytest), `validate-content` (added in Task 13). Write `backend/tests/conftest.py` (`app` fixture with `Settings(db_path=tmp_path/"db.sqlite", content_dir=ROOT/"content", timezone="UTC", tutor_provider="none", runner_timeout_s=0.5)` + `LifespanManager`; `client` fixture with `AsyncClient`), `test_config.py`:

```python
def test_settings_use_de_env_prefix_and_local_defaults(monkeypatch, tmp_path):
    monkeypatch.setenv("DE_DB_PATH", str(tmp_path / "x.db"))
    settings = Settings()
    assert settings.db_path == tmp_path / "x.db"
    assert settings.cors_origin == "http://localhost:5180"
    assert settings.pyspark_timeout_s == 120.0
```

and `test_health.py`:

```python
async def test_health(client):
    response = await client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
```

- [ ] **Step 5: Install and run**

Run: `cd backend && uv sync && .venv/bin/pytest tests/test_health.py tests/test_config.py -q` — Expected: 2 passed.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "chore: scaffold de_academy backend from dsa_academy"
```

---

### Task 2: DE content schema and registry

**Files:**
- Create: `backend/app/content/{__init__,schema,registry}.py`
- Test: `backend/tests/test_content.py`

**Interfaces:**
- Produces: `load_content(content_dir: Path) -> ContentBundle`; `class ContentError(Exception)`; `class ContentRegistry(bundle: ContentBundle)` with `track(slug) -> TrackContent`, `question(slug) -> Question`, `quiz_bank(slug) -> QuizBank`, `questions_for_track(track) -> list[Question]`, `quiz_banks() -> list[QuizBank]` (all getters raise `KeyError` for unknown slugs); `ContentBundle(tracks: dict[str, TrackContent], questions: dict[str, Question], quizzes: dict[str, QuizBank])`.
- Content tree: `content/tracks/<slug>.yaml`; `content/questions/<track>/<slug>/` with `meta.yaml` (`QuestionMeta` fields), `statement.md`, optional `approach.md`, optional `answer.md`, `hints.yaml` (list of Hint), `starter.{py,sql}`, `reference.{py,sql}`, `tests.yaml` or `visible_test.py`+`hidden_test.py`; `content/quizzes/<slug>.yaml`.

Pydantic models in `schema.py` (exact names/fields):

```python
Difficulty = Literal["beginner", "intermediate", "advanced"]
Engine = Literal["python", "sql", "pyspark"]
QuestionType = Literal["coding", "conceptual"]

class TopicSpec(BaseModel):
    slug: str; title: str; description: str

class TrackContent(BaseModel):
    slug: str; title: str; description: str; topics: list[TopicSpec]
    notes: list[str] = Field(default_factory=list); order: int

class ParameterSpec(BaseModel):
    name: str; type: str

class SourceRef(BaseModel):
    name: str; ref: str; url: str | None = None; attribution: str | None = None

class QuestionMeta(BaseModel):
    slug: str; title: str; track: str; topic: str; type: QuestionType
    difficulty: Difficulty; estimated_minutes: int = Field(gt=0)
    tags: list[str] = Field(default_factory=list); source: SourceRef | None = None
    engine: Engine | None = None; function_name: str | None = None
    parameters: list[ParameterSpec] = Field(default_factory=list)
    return_type: str | None = None
    time_complexity: str | None = None; space_complexity: str | None = None

class Hint(BaseModel):
    level: int = Field(ge=1, le=4); text: str = Field(min_length=1)

class TestCase(BaseModel):
    name: str; args: list[Any]; expected: Any; visible: bool = False

class OperationCase(BaseModel):
    name: str; ops: list[list[Any]]; expected: list[Any]; visible: bool = False

class SqlTestCase(BaseModel):
    name: str; expected: list[list[Any]]; visible: bool = False
    order_matters: bool = False; schema: str | None = None

class SqlTests(BaseModel):
    schema: str = Field(min_length=1); cases: list[SqlTestCase]

class SparkTable(BaseModel):
    schema: list[tuple[str, str]]; rows: list[list[Any]]

class SparkTableArg(BaseModel):
    model_config = ConfigDict(extra="forbid"); table: str
class SparkValueArg(BaseModel):
    model_config = ConfigDict(extra="forbid"); value: Any
SparkCallArg = SparkTableArg | SparkValueArg

class SparkTestCase(BaseModel):
    name: str; call: dict[str, SparkCallArg]; expected: Any
    visible: bool = False; order_matters: bool = False

class SparkTests(BaseModel):
    tables: dict[str, SparkTable]; cases: list[SparkTestCase]

class Question(BaseModel):
    meta: QuestionMeta; statement: str
    approach: str | None = None; hints: list[Hint] = Field(default_factory=list)
    starter_code: str | None = None; reference_code: str | None = None
    cases: list[TestCase] = Field(default_factory=list)
    operations: list[OperationCase] = Field(default_factory=list)
    visible_test_script: str | None = None; hidden_test_script: str | None = None
    sql_tests: SqlTests | None = None; spark_tests: SparkTests | None = None
    answer: str | None = None

class QuizOption(BaseModel):
    text: str = Field(min_length=1); correct: bool = False

class QuizItem(BaseModel):
    id: str; prompt: str = Field(min_length=1); options: list[QuizOption]
    explanation: str = Field(min_length=1); multi: bool = False
    community_recall: bool = False; source: SourceRef | None = None

class QuizBank(BaseModel):
    slug: str; title: str; track: str; description: str; items: list[QuizItem]

class ContentBundle(BaseModel):
    tracks: dict[str, TrackContent]; questions: dict[str, Question]
    quizzes: dict[str, QuizBank]
```

- [ ] **Step 1: Write failing tests** in `backend/tests/test_content.py` using a `write_content(root, ...)` helper that writes valid minimal files, then mutate one thing per test:
  - `test_load_content_reads_tracks_questions_and_quizzes`
  - `test_rejects_unknown_track_or_topic_on_question`
  - `test_rejects_coding_question_without_hints_1_to_4`
  - `test_python_question_requires_exactly_one_mode` (cases vs operations vs script files)
  - `test_rejects_fewer_than_two_visible_or_four_hidden_cases` (parametrized python/sql/spark)
  - `test_operations_case_expected_length_matches_ops_and_first_expected_is_null`
  - `test_sql_tests_require_schema_and_rows_as_lists`
  - `test_spark_call_args_must_reference_declared_tables_or_scalars`
  - `test_conceptual_question_requires_answer_and_no_engine_or_tests`
  - `test_quiz_bank_requires_two_options_and_correct_count` (single-correct requires exactly one `correct: true`; `multi: true` requires ≥1)
  - `test_rejects_slug_mismatch_with_directory_or_filename`
- [ ] **Step 2: Run tests** — Expected: all FAIL (module missing).
- [ ] **Step 3: Implement schema + loader/validator** (structure and wording errors include file path + question slug). Validation rules: 4 hints for every coding question (levels exactly 1–4); coding requires `engine`, starter/reference; python engine: function_name a non-keyword identifier, exactly one of `{cases}` / `{operations}` / `{visible_test_script+hidden_test_script}`; SQL: only `sql_tests`, starter.sql/reference.sql; PySpark: only `spark_tests`, `function_name` required, every `call` key must equal `meta.parameters` names, every `table` arg names a key in `tables`; conceptual: `answer` required, no engine/starter/reference/hints/tests; all `expected`/args JSON-serializable; quizzes: track exists, unique item ids, ≥1 and correct count rules, `multi` flag consistent.
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_content.py -q` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add DE content schema and registry"`

---

### Task 3: Python runner — operations and script modes, shared subprocess helpers

**Files:**
- Modify: `backend/app/services/runner.py`, `backend/app/services/harness_source.py`
- Test: `backend/tests/test_runner.py`

**Interfaces:**
- Produces in `app/services/runner.py`:
  - `LimitSpec(cpu_seconds: int = 4, address_space_mb: int | None = 512, nofile: int = 64, fsize_mb: int = 1)`; `DEFAULT_LIMITS = LimitSpec()`
  - `run_isolated(files, entry, output_files=(), *, timeout_s=8.0, env_extra: Mapping[str,str] | None = None, limits: LimitSpec = DEFAULT_LIMITS, temp_prefix: str = "de-run-") -> IsolatedOutcome`
  - `parse_results_jsonl(text: str) -> tuple[list[CaseResult], dict[str, Any] | None]`; `case_status(returncode: int | None, timed_out: bool, expected_count: int, results: Sequence[CaseResult], fatal: dict[str, Any] | None) -> RunStatus`
  - `OperationCaseSpec(name: str, ops: list[list[Any]], expected: list[Any], visible: bool, class_name: str)`; `ScriptCaseSpec(name: str, script_file: str, script_source: str, visible: bool)`; existing `CaseSpec` unchanged
  - `class PythonRunner: async def run(self, code: str, cases: Sequence[CaseSpec | OperationCaseSpec | ScriptCaseSpec], *, timeout_s: float = 8.0) -> RunResult` (replaces `SubprocessRunner`; same JSONL protocol, `solution.py` + `harness.py` + `cases.json` + script files)
- Harness contract: `solution.py` loaded as module and registered as `sys.modules["solution"]`; script-mode test files run with globals `{"solution": module, "__name__": "__main__"}` (PySpark harness adds `spark`). Ops mode: first op `[ClassName, *args]` instantiates `getattr(solution, ClassName)`, later ops call methods on the instance; compare return values to `expected` (None matches null).

- [ ] **Step 1: Write failing tests** in `backend/tests/test_runner.py`:
  - `test_call_case_passes_and_reports_wrong_answer`
  - `test_operations_case_instantiates_class_and_checks_sequence` (class with `__init__(self, cap)` and `get(self, k)`; ops `[["LRU", 2], ["get", 3]]`, expected `[None, 5]` → passed)
  - `test_operations_constructor_error_is_per_case_error_not_fatal` (`status == "error"`, `cases[0].error_type == "ValueError"`, `fatal is None`)
  - `test_script_mode_sees_solution_module_and_import` (script uses both `solution.VALUE` and `import solution; assert solution.VALUE == 4`)
  - `test_script_mode_reports_visible_pass_and_hidden_failure` (visible asserts 4, hidden asserts 5 → `status == "failed"`, visible passed, hidden failed and `visible is False`)
  - `test_script_mode_infinite_loop_times_out` (`while True: pass`, `timeout_s=0.5` → `status == "timeout"`)
  - `test_run_isolated_passes_env_extra_and_custom_limits` (`env_extra={"FOO": "bar"}` visible in child stdout; `LimitSpec(cpu_seconds=2, address_space_mb=128, nofile=16)` accepted)
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** — generalize `_apply_limits` as `make_limits(limit_spec)` closure passed to `preexec_fn`; merge `env_extra` into the child env (`PATH`, `PYTHONHASHSEED=0`, `PYTHONDONTWRITEBYTECODE=1`, `LANG/LC_ALL=C.UTF-8`, then `env_extra`); update harness for `kind` in `call`/`ops`/`script`; keep per-case timing and partial JSONL survival; script case payload has no expected/actual. `PythonRunner` rejects >64 KiB code with `ValueError`.
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_runner.py -q` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: extend python runner with operations and script test modes"`

---

### Task 4: SQL runner on DuckDB

**Files:**
- Create: `backend/app/services/{sql_runner.py,sql_harness_source.py}`
- Test: `backend/tests/test_sql_runner.py`

**Interfaces:**
- Produces: `SqlCaseSpec(name: str, schema: str, expected: list[list[Any]], visible: bool, order_matters: bool = False)`; `class SqlRunner: async def run(self, code: str, cases: Sequence[SqlCaseSpec], *, timeout_s: float = 15.0) -> RunResult`; runs via `run_isolated` with `LimitSpec(cpu_seconds=8, address_space_mb=1024, nofile=64, fsize_mb=1)`.

**Harness contract (`sql_harness_source.py`, entry `harness.py`):**
- Reject student SQL with `len(duckdb.extract_statements(code)) != 1` as per-case error `error_type="MultipleStatements"`, `error_message="Submit exactly one SQL statement."`
- Each case: `duckdb.connect(":memory:")`; `conn.execute(case["schema"])`; `cur = conn.execute(code)`; if `cur.description is None` emit error `NoResultSet` / `"Submission must be a SELECT that returns rows."`; else `rows = cur.fetchall()` normalized; close connection in `finally`.
- Cell normalization (applied to actual and expected): `None→None`; `bool`; integral `float`/`Decimal` → `int`, other `Decimal` → `float`; NaN/Inf → `str(v)`; `date`/`datetime`/`time` → `isoformat()`; lists/tuples → lists recursively; dicts → dict; anything else → `str(v)`.
- Row comparison: ordered list equality if `order_matters`, otherwise equal as a multiset keyed by canonical `json.dumps(row, sort_keys=True)`. NULL equals NULL.
- Emit the same JSONL payload shape as the Python harness (`name`, `visible`, `passed`, `actual`, `expected`, `error_type`, `error_message`, `traceback`, `duration_ms`, or `fatal`).

- [ ] **Step 1: Write failing tests** `backend/tests/test_sql_runner.py`:
  - `test_reference_query_passes_all_cases` (`SELECT dept, count(*) AS n FROM employees GROUP BY dept`)
  - `test_wrong_result_reports_actual_and_expected` (visible case)
  - `test_multiple_statements_rejected` (`"select 1; drop table employees"` → `status == "error"`, case `error_type == "MultipleStatements"`)
  - `test_non_select_rejected` (`"create table x(i int)"` → `error_type == "NoResultSet"`)
  - `test_case_schema_override_runs_in_isolated_database` (`select count(*) from t` with expected `[[1]]` and `[[2]]` using two schemas)
  - `test_numeric_and_null_normalization` (`select null, 10.0::decimal(10,2)` matches expected `[[None, 10]]`)
  - `test_ordered_and_unordered_comparison`
  - `test_recursive_cte_times_out` (`WITH RECURSIVE t(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM t) SELECT sum(x) FROM t`, `timeout_s=0.5` → `status == "timeout"`)
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement runner + harness** per the contract above, reusing `run_isolated`, `parse_results_jsonl`, `case_status` from `runner.py`.
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_sql_runner.py -q` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add DuckDB SQL runner"`

---

### Task 5: PySpark runner and JRE bootstrap

**Files:**
- Create: `backend/app/services/{pyspark_runner.py,pyspark_harness_source.py}`
- Modify: `Makefile` (add `setup-jre` target)
- Test: `backend/tests/test_pyspark_runner.py`

**Interfaces:**
- Produces: `SparkCaseSpec(name: str, visible: bool, tables: dict[str, dict[str, Any]], call: dict[str, dict[str, Any]], expected: Any, order_matters: bool = False, function_name: str = "solve")`; `find_java_home() -> Path | None`; `class PySparkRunner: async def run(self, code: str, cases: Sequence[SparkCaseSpec], *, timeout_s: float = 120.0) -> RunResult`.
- `find_java_home()` order: `JAVA_HOME` env (with `bin/java`), `backend/.tools/jdk-*/bin/java`, `../study_DE_interviews/.tools/jdk-*/bin/java`.
- `make setup-jre`: if `backend/.tools/jdk-*/bin/java` missing, copy the `jdk-*` dir from `../study_DE_interviews/.tools/` when present, else download `https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jre/hotspot/normal/eclipse` and extract into `backend/.tools/`.
- Harness (`pyspark_harness_source.py`): create one session (`local[1]`, `spark.ui.enabled=false`, `spark.sql.shuffle.partitions=2`, `spark.driver.memory=1g`, `spark.driver.bindAddress=127.0.0.1`, `spark.driver.host=127.0.0.1`, log level ERROR); per case build DataFrames with DDL schema string `", ".join(f"`{c}` {t}" for c, t in schema)`, call `fn(spark, **{param: DataFrame or scalar})`; DataFrame result → `collect()` rows normalized with the Task 4 cell rules (integral floats/Decimals → int, dates → isoformat); non-DataFrame result → recursive normalize then `==`; row comparison ordered vs multiset as in Task 4; per-case errors with traceback filtered to `solution.py`; stop session in `finally`.
- Missing JRE → `RunResult(status="error", cases=[], fatal={"fatal": "JreNotFound", "message": "No Java 17 runtime found. Run `make setup-jre`."}, ...)`.
- Subprocess env: pass `JAVA_HOME`, `SPARK_LOCAL_IP=127.0.0.1`, `PYSPARK_PYTHON=sys.executable`, `PYSPARK_DRIVER_PYTHON=sys.executable` via `env_extra`; limits `LimitSpec(cpu_seconds=90, address_space_mb=None, nofile=1024, fsize_mb=64)`.

- [ ] **Step 1: Write failing tests** `backend/tests/test_pyspark_runner.py`:
  - `test_reference_function_passes_and_compares_rows_unordered` (group/aggregate on a 3-row fixture, expected rows in scrambled order)
  - `test_wrong_result_reports_actual_for_visible_case`
  - `test_scalar_return_compares_value` (function returning `df.count()`)
  - `test_dates_and_decimals_normalize_to_json_safe` (DATE column returns ISO string)
  - `test_missing_jre_is_actionable_error` (monkeypatch `find_java_home` to `None` → `status == "error"`, `fatal["fatal"] == "JreNotFound"`, message mentions `make setup-jre`)
- [ ] **Step 2: Run** — Expected: FAIL. Run `make setup-jre` once in the repo.
- [ ] **Step 3: Implement runner, harness, and `setup-jre` target.**
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_pyspark_runner.py -q` — Expected: all pass (allow ~60 s; JVM startup per submission).
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add local PySpark runner and JRE bootstrap"`

---

### Task 6: Grading, engine dispatch, and redaction

**Files:**
- Create: `backend/app/services/grading.py`
- Test: `backend/tests/test_grading.py`

**Interfaces:**
- Produces:
  - `python_specs(question: Question, visible_only: bool = False) -> list[CaseSpec | OperationCaseSpec | ScriptCaseSpec]`
  - `sql_specs(question: Question, visible_only: bool = False) -> list[SqlCaseSpec]`
  - `spark_specs(question: Question, visible_only: bool = False) -> list[SparkCaseSpec]`
  - `async def run_question(question: Question, code: str, settings: Settings, *, visible_only: bool) -> RunResult` — dispatches on `meta.engine` with `settings.runner_timeout_s` (Python), `settings.sql_runner_timeout_s` (SQL), `settings.pyspark_timeout_s` (PySpark); raises `ValueError` for non-coding questions.
  - `redact_for_client(results: Sequence[CaseResult]) -> list[CaseOut]` (hidden: `error_message`, `expected`, `actual`, `traceback` all `None`; visible keeps all)
  - `run_error(result: RunResult) -> RunErrorOut | None` (fatal dict → `RunErrorOut`; error status with no per-case errors → generic message)

- [ ] **Step 1: Write failing tests** `backend/tests/test_grading.py`:
  - `test_python_specs_choose_mode_and_respect_visible_only` (cases, operations with class_name, script mode yields visible script always and hidden script only when `visible_only=False`)
  - `test_sql_specs_inherit_or_override_schema`
  - `test_spark_specs_include_only_called_tables_and_scalar_args`
  - `test_run_question_dispatches_engine_with_its_timeout` (monkeypatch `PythonRunner.run`, `SqlRunner.run`, `PySparkRunner.run`; assert `timeout_s` values `settings.runner_timeout_s` / `sql_runner_timeout_s` / `pyspark_timeout_s`)
  - `test_redact_hides_hidden_details_for_every_engine` (hidden `CaseResult` with expected/actual/error_message/traceback → all `None`; visible keeps them)
  - `test_run_error_maps_fatal_and_silent_error`
  - `test_run_question_rejects_conceptual_question`
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `grading.py`; in `python_specs` script files are named `visible_test.py` / `hidden_test.py`.
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_grading.py -q` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add engine-agnostic grading and hidden redaction"`

---

### Task 7: Persistence, domain rules, and progress service

**Files:**
- Create/replace: `backend/app/db/models.py`, `backend/app/services/progress.py`
- Copy tests from `../dsa_academy/backend/tests/`: `test_xp.py`, `test_streaks.py`, `test_mastery.py`
- Test: `backend/tests/test_progress.py`

**Interfaces:**
- Tables (fresh SQLite, no playground tables): `question_progress` (`question_slug` PK; `first_seen_at`, `first_solved_at`, `last_pass_at`, `last_attempt_at`, `solve_count`, `independent_solve_count`, `max_hint_level`, `best_solve_hint_level`, `mastery_state`), `attempts` (`id`, `question_slug`, `mode`, `code`, `passed`, `total`, `status`, `max_hint_level_at_submit`, `duration_ms`, `created_at`), `hint_reveals` (`id`, `question_slug`, `level`, `created_at`), `mistakes` (`id`, `question_slug`, `attempt_id` unique nullable, `type`, `source`, `note`, `created_at`), `xp_events` (`id`, `kind`, `question_slug` nullable, `amount`, `created_at`, `metadata_json`), `tutor_messages` (`id`, `question_slug`, `role`, `content`, `created_at`), `concept_reviews` (`id`, `question_slug` unique, `reveal_count`, `first_revealed_at`, `last_revealed_at`, `rating` nullable, `updated_at`), `interview_sessions` (`id`, `question_slug`, `track`, `difficulty`, `time_limit_s`, `started_at`, `finished_at`, `status`, `report`, `verdict`), `interview_messages` (`id`, `session_id`, `role`, `content`, `created_at`), `app_meta`.
- `class ProgressService`: `__init__(self, content: ContentRegistry, session_factory, tz: tzinfo)`; methods `async reveal_hint(slug, level) -> str` (`HintOrderError`, `ValueError` for non-coding), `async record_submission(question, code, mode, result) -> SubmissionOutcome`, `async progress_for(slug) -> ProgressInfo`, `async add_manual_mistake(slug, attempt_id, type, note) -> MistakeInfo`, `async reveal_concept(slug) -> str`, `async rate_concept(slug, rating: Literal["got-it","needs-review"]) -> ConceptReviewInfo`, `async concept_progress(slug) -> ConceptReviewInfo | None`, `async profile() -> ProfileInfo`, `async dashboard() -> DashboardInfo`. Dataclasses live in `progress.py`: `ProfileInfo`, `ProgressInfo(mastery_state, best_solve_hint_level, max_hint_level, solve_count, first_solved_at, last_pass_at, last_code)`, `SubmissionOutcome(attempt_id, xp_awarded, mistake_type, profile)`, `ConceptReviewInfo(question_slug, reveal_count, first_revealed_at, last_revealed_at, rating)`, `DashboardInfo(profile, tracks, continue_question, recent_activity, concept_counts)`.
- Rules: reuse `core/{xp,mastery,streaks}.py`; XP only on first passing submit of a coding question using highest hint level revealed since previous pass; mastery best-solve-ever; `run` records an attempt (streak day) but never awards XP or mastery; hints strictly 1→5 (level 5 returns `reference_code`); `reveal_concept` increments `reveal_count`, returns `answer`, no XP/attempts; `rate_concept` raises `ValueError` if never revealed; streak days = `attempts.created_at ∪ concept_reviews.last_revealed_at` in local tz; manual mistake upserts by `attempt_id` with `source="manual"`.

- [ ] **Step 1: Write failing tests** `test_progress.py`:
  - `test_first_pass_awards_xp_and_later_passes_do_not`
  - `test_hint_multiplier_uses_highest_hint_since_previous_pass`
  - `test_independent_resolve_upgrades_mastery_without_extra_xp`
  - `test_run_records_attempt_and_streak_day_without_xp`
  - `test_concept_reveal_and_rate_have_no_xp_or_attempts` (rate before reveal raises `ValueError`)
  - `test_concept_reveal_counts_toward_streak`
  - `test_manual_mistake_upserts_by_attempt_id`
  - `test_dashboard_groups_by_track_and_reports_continue_question`
  - `test_unknown_question_raises_key_error`
- [ ] **Step 2: Run** — Expected: FAIL. Run copied `test_xp.py`, `test_streaks.py`, `test_mastery.py` — Expected: pass (copied untouched).
- [ ] **Step 3: Implement `models.py` and `progress.py`** following the interfaces and rules (adapt `../dsa_academy/backend/app/services/progress.py`).
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_progress.py tests/test_xp.py tests/test_streaks.py tests/test_mastery.py -q` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add question progress, concept reviews, and domain rules"`

---

### Task 8: API — meta, catalog/tracks, profile/dashboard, quiz banks

**Files:**
- Create: `backend/app/api/{deps,meta,catalog,profile,quiz}.py`; `backend/app/schemas/{common,catalog,profile,quiz}.py`
- Create: `backend/tests/content_fixtures.py` (`write_fixture_content(root)` writes track `python` (topic `basics`), coding question `sum-two` (cases mode), conceptual question `idempotency`, quiz bank `demo-bank` with 2 items; plus `sql` track with one SQL coding question `sql-count` if useful)
- Modify: `backend/app/main.py` (lifespan loads `ContentRegistry(load_content(settings.content_dir))`, wires `app.state.content`, `app.state.progress`, `app.state.tutor_provider`, routes); `backend/tests/conftest.py` (`app` fixture writes fixture content to `tmp_path/"content"`; add `real_content_dir = ROOT/"content"` constant for later tasks)
- Test: `backend/tests/test_api_meta.py`, `test_api_catalog.py`, `test_api_profile.py`, `test_api_quiz.py`

**Interfaces:**
- `GET /api/meta` → `MetaOut{app_version, tutor_enabled, tutor_provider, tutor_model}`
- `GET /api/tracks` → `list[TrackSummaryOut{slug,title,description,order,topics:[{slug,title,description,question_count}],total_questions,mastered,solved_with_hints,in_progress}]`
- `GET /api/tracks/{track}` → `TrackDetailOut{slug,title,description,order,topics,questions:[{slug,title,type,engine,difficulty,topic,estimated_minutes,mastery_state,has_source}]}` (404 unknown)
- `GET /api/profile` → `ProfileOut{total_xp,level,xp_into_level,xp_for_next,current_streak,longest_streak,solved_count,mastered_count}`
- `GET /api/dashboard` → `DashboardOut{profile,tracks,continue_question:{slug,title,track,type,last_attempt_at}|null,recent_activity:[{id,question_slug,question_title,mode,status,passed,total,created_at}],concept_reviews:{total,got_it,needs_review}}`
- `GET /api/quizzes` → `list[QuizBankSummaryOut{slug,title,track,description,item_count}]`; `GET /api/quizzes/{slug}` → `QuizBankOut{slug,title,track,description,items:[{id,prompt,options:[{text,correct}],explanation,multi,community_recall,source}]}` (404 unknown)
- `app/api/deps.py`: `get_settings`, `get_content`, `get_progress_service` reading `request.app.state`.

- [ ] **Step 1: Write failing tests**:
  - `test_meta_reports_tutor_disabled_when_provider_none` (`tutor_enabled is False`; response contains no API keys)
  - `test_tracks_include_question_counts_by_type` (fixture: python track total 2)
  - `test_track_detail_lists_questions_without_solutions` (no `reference_code`, `answer`, `approach` in payload)
  - `test_unknown_track_returns_404`
  - `test_profile_and_dashboard_start_empty` (zeros; `continue_question is None`; tracks listed)
  - `test_quiz_list_and_detail_include_correct_flags_and_no_db_writes` (fetch quiz endpoints; assert counts in `attempts`, `xp_events` stay 0)
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the routers, schemas, main.py wiring, and fixture content helper. Map `ProgressService` dataclasses to response models explicitly.
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_api_meta.py tests/test_api_catalog.py tests/test_api_profile.py tests/test_api_quiz.py -q` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add catalog, dashboard, and quiz API"`

---

### Task 9: Question API — detail, hints, run/submit, approach, concepts

**Files:**
- Create: `backend/app/api/questions.py`, `backend/app/schemas/run.py`
- Modify: `backend/app/main.py` (include router)
- Test: `backend/tests/test_api_questions.py`

**Interfaces:**
- `GET /api/questions/{slug}` → `QuestionDetailOut{slug,title,track,topic,type,difficulty,estimated_minutes,tags,source,statement,engine,function_name,parameters,return_type,time_complexity,space_complexity,starter_code,hints_revealed:[{level,text}],progress:ProgressOut,approach_available:bool,last_code:str|None,concept_review:ConceptReviewOut|None}`. Never includes `reference_code`, `approach`, test cases, or `answer` (even when revealed — reveal endpoint returns the answer).
- `POST /api/questions/{slug}/hints/{level}` → `HintOut{level,text}`; 404 unknown slug, 409 non-coding or out-of-order, 422 invalid level; level 5 returns `reference_code`.
- `POST /api/questions/{slug}/run` body `RunRequest{code:str, mode:Literal["run","submit"]}` → `RunResponse{attempt_id,status,cases:[CaseOut],summary:{total,passed,failed,duration_ms},xp_awarded,mistake_type,profile:ProfileOut,progress:ProgressOut{question_slug,mastery_state,best_solve_hint_level,max_hint_level,solve_count,first_solved_at,last_pass_at},error:RunErrorOut|None}`; 404 unknown, 409 non-coding, 413 code > 64 KiB; calls `grading.run_question(question, code, settings, visible_only=(mode == "run"))` then `progress.record_submission` then `redact_for_client`.
- `POST /api/questions/{slug}/mistakes` body `MistakeRequest{attempt_id:int,type:str,note:str|None}` → `MistakeOut`; 409 non-coding, 422 invalid.
- `GET /api/questions/{slug}/approach` → `ApproachOut{approach:str}`; 404 if no approach; 409 `"approach notes unlock after a passing submit or hint level 5"` unless `progress.last_pass_at is not None or progress.max_hint_level >= 5` (`approach_available` in detail uses the same rule).
- `POST /api/questions/{slug}/concept/reveal` → `ConceptRevealOut{answer,review:ConceptReviewOut}`; 409 non-conceptual.
- `POST /api/questions/{slug}/concept/rate` body `{rating: Literal["got-it","needs-review"]}` → `ConceptReviewOut`; 409 non-conceptual or not yet revealed.

- [ ] **Step 1: Write failing tests** `backend/tests/test_api_questions.py`:
  - `test_coding_detail_includes_starter_but_not_reference_or_approach`
  - `test_conceptual_detail_omits_answer_and_engine_fields`
  - `test_hint_progression_level_five_returns_reference_and_bad_order_409` (1→2→3→4→5 allowed; skipping 3 fails 409; skipping on first call fails 409; level 0/6 → 422)
  - `test_conceptual_hints_endpoint_returns_409`
  - `test_run_mode_returns_visible_cases_only_and_submit_returns_all_redacted` (Python fixture `sum-two` with a visible failing and hidden failing check; hidden `expected/actual/error_message/traceback` are `None`)
  - `test_sql_question_run_end_to_end_through_api` (fixture `sql-count` returns rows; wrong SQL fails with visible actual)
  - `test_oversized_code_returns_413`
  - `test_approach_locked_until_pass_or_hint_five` (409 before; after passing submit or hint 5 → 200 and `approach_available is True`)
  - `test_concept_reveal_then_rate_persists` (rate before reveal 409; reveal returns `answer.md`; rate returns rating; reveal twice increments `reveal_count`; no XP/attempt rows)
  - `test_mistake_classification_records_attempt_and_hidden_fields_absent`
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the router and schemas; reuse `grading` and `ProgressService`; translate `HintOrderError` → 409, unknown slug → 404.
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_api_questions.py -q` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add question API with hints, run/submit, approach, and concepts"`

---

### Task 10: Tutor and interview simulation

**Files:**
- Create/adapt: `backend/app/services/{tutor.py,tutor_prompts.py,interview.py}`, `backend/app/api/{tutor.py,interview.py}`, `backend/app/schemas/{tutor.py,interview.py}` (adapt from `../dsa_academy/backend/app/...`)
- Test: `backend/tests/test_tutor.py`, `test_api_tutor.py`, `test_interview.py`, `test_api_interview.py` (adapt the dsa_ equivalent tests to questions/tracks)

**Interfaces:**
- `TutorService(content, progress, provider)` with `build_context(slug)` made public for tests; SSE event/error format copied from `dsa_academy` (`lib/sse.ts` client contract unchanged).
- Endpoints: `GET /api/questions/{slug}/messages` → list `{id,role,content,created_at}` oldest first (served even when provider disabled); `POST /api/questions/{slug}/messages` body `{message: str, code: str = "", mode: Literal["chat","debrief"] = "chat", attempt_id: int | None = None}` → SSE stream (`data: {"type": "delta", "text": ...}` / `{"type": "error", "message": ...}`, same event contract as `lib/sse.ts`); `DELETE /api/questions/{slug}/messages` → 204; when provider is disabled POST returns 503 `"tutor is not configured"` and persists no row.
- Tutor context: track + topic, statement, hints revealed up to `max_hint_level` only, `reference_code` only when `max_hint_level >= 5`, `approach` only when eligible (passed or hint 5), attempt facts (status/count/passed/total + visible failing case info only — never hidden expected/actual/error), conceptual: `answer` only if `last_revealed_at` exists. Prompt guardrails (in `tutor_prompts.py`): no complete/pasteable implementation below hint level 5; never reveal beyond highest hint; one question at a time (~150 words); deterministic tests are authoritative; hidden tests are never mentioned.
- `InterviewService(content, progress, provider, tz)`: `async start(track: str = "any", difficulty: str = "any", time_limit_s: int = 2700) -> InterviewStart` selects a random **coding** question matching track/difficulty; response `InterviewSessionOut{session_id,question:{slug,title,statement,engine,starter_code,difficulty},track,difficulty,time_limit_s,started_at,status}` — no topic/tags/complexity/approach/hints/reference; `async stream(session_id, message)` SSE interviewer chat; `async finish(session_id) -> InterviewReportOut{report,verdict,status}`; `async history(session_id)`.
- Endpoints: `POST /api/interview/sessions` body `{track?: str="any", difficulty?: str="any", time_limit_s?: int=2700}` → `InterviewSessionOut`; `GET /api/interview/sessions/{id}` → session + persisted messages; `POST /api/interview/sessions/{id}/chat` → SSE; `POST /api/interview/sessions/{id}/finish` → `InterviewReportOut`. In-session submissions use `POST /api/questions/{slug}/run` and count as normal attempts. Report verdict is parsed from the first `Verdict:` line; without a provider the report falls back to run facts.
- Reuse provider factory from `services/tutor_providers.py`; `create_app` stores `app.state.tutor_provider`.

- [ ] **Step 1: Write failing tests**:
  - `test_tutor_context_excludes_hidden_tests_and_unrevealed_reference` (hidden expected string and `reference.py` body absent before hint 5; present reference after hint 5; revealed hints included only up to max)
  - `test_tutor_context_excludes_conceptual_answer_until_revealed`
  - `test_tutor_chat_503_and_no_persisted_rows_when_disabled`
  - `test_tutor_chat_streams_and_persists_history` (fake provider yielding tokens; `GET messages` oldest-first; `DELETE` clears)
  - `test_interview_start_selects_matching_track_and_hides_answers` (only coding questions of requested track/difficulty; no hints/reference/approach in response)
  - `test_interview_finish_parses_first_verdict_line_and_falls_back_without_provider`
  - `test_interview_attempts_count_as_normal_attempts`
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** tutor + interview, adapting the dsa_academy services and prompts; update `main.py` to include routers and raise `test_api_tutor`/`test_api_interview` equivalents.
- [ ] **Step 4: Run tests** — `cd backend && .venv/bin/pytest tests/test_tutor.py tests/test_api_tutor.py tests/test_interview.py tests/test_api_interview.py -q` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: adapt Socratic tutor and interview simulation to DE tracks"`

---

### Task 11: Frontend scaffold, API client/types, and shared components

**Files:**
- Copy from `../dsa_academy/frontend/` (keep structure): `package.json`, `package-lock.json`, `tsconfig*.json`, `.oxlintrc.json`, `index.html`, `src/{main.tsx,index.css,App.css}`, `src/test/setup.ts`, `src/components/ui/*`, `src/lib/{sse.ts,queryClient.ts,format.ts,editorSettings.ts}`, `src/hooks/{useDeviceLayout.ts,useMediaQuery.ts,useVisualViewport.ts,useEditorSettings.ts,useInterviewStream.ts,useTutorStream.ts}`, `src/components/{AppShell,CodeEditor,ViewTabs,WorkspaceLayout,RunControls,HintLadder,ResultsPanel,MistakePicker,LevelBadge,StreakPill,XPBar,ContinueCard,RecentActivity,EmptyState,TutorPanel,InterviewReport,InterviewWorkspace,InterviewSetup}.tsx`, `src/components/editor/*`, `src/components/pythonCompletion.ts`, `src/api/client.ts`, `src/lib/sse.test.ts`, `src/lib/editorSettings.test.ts`, `src/components/pythonCompletion.test.ts`
- Modify: `package.json` (name `de-academy-frontend`, add `@codemirror/lang-sql`), `vite.config.ts` (`server.port: 5180`, proxy `/api` → `http://127.0.0.1:8010`), `index.html` (title `DE Academy`), `public/manifest.webmanifest` + `public/icons*` (name `DE Academy`), `src/components/CodeEditor.tsx`, `src/components/ResultsPanel.tsx`, `src/components/AppShell.tsx`, `src/hooks/useTutorStream.ts` (accept `questionSlug`, POST to `/api/questions/${questionSlug}/messages` with `{message, code, mode, attempt_id}`, DELETE same path), `src/hooks/useInterviewStream.ts` (adapt to Task 10 interview routes/payloads), `Makefile`
- Create: `frontend/src/api/types.ts` (replace), `frontend/src/hooks/queries.ts` (replace), tests `CodeEditor.test.tsx`, `ResultsPanel.test.tsx`, `AppShell.test.tsx` (adapt from dsa)
- Do NOT copy: `src/components/playground/*`, `src/hooks/{playground.ts,usePlaygroundTutorStream.ts}`, `src/pages/Playground.tsx`, any dsa page tests unless named below.

**Interfaces:**
- `CodeEditor` gains `language?: "python" | "sql"` (default `"python"`); SQL uses `sql()` from `@codemirror/lang-sql`; Python completion only in `"python"`.
- `ResultsPanel` gains `renderTables?: boolean`; when true, any `actual`/`expected` that is a list of lists renders as an HTML table (SQL rows); hidden cases stay redacted as before.
- `src/api/types.ts` exports: `Profile`, `Meta`, `SourceRef`, `ParameterSpec`, `TrackSummary`, `TopicSummary`, `TrackDetail`, `QuestionSummary`, `QuestionDetail`, `Hint`, `CaseResult`, `RunSummary`, `RunResponse`, `RunError`, `Dashboard`, `RecentAttempt`, `ConceptReview`, `QuizBankSummary`, `QuizBank`, `QuizItem`, `QuizOption`, `InterviewStart`, `InterviewSession`, `InterviewReport`.
- `src/hooks/queries.ts` exports TanStack hooks over the Task 8–10 endpoints: `useMeta`, `useProfile`, `useDashboard`, `useTracks`, `useTrack`, `useQuestion`, `useRunQuestion`, `useRevealHint`, `useClassifyMistake`, `useApproach`, `useRevealConcept`, `useRateConcept`, `useQuizBanks`, `useQuizBank`, `useStartInterview`, `useInterviewSession`, `useFinishInterview`.
- `AppShell` nav labels/links: Dashboard `/`, Tracks `/tracks`, Quiz `/quiz`, Interview `/interview`.

- [ ] **Step 1: Copy files and update configs** — run `npm install` in `frontend/` after edits; verify `npm run typecheck` only after pages exist (Task 12); run `npm run test -- src/lib src/components/CodeEditor.test.tsx src/components/ResultsPanel.test.tsx src/components/AppShell.test.tsx`.
- [ ] **Step 2: Write/extend component tests**:
  - `CodeEditor.test.tsx`: renders Python editor by default; `language="sql"` mounts without Pyodide/python-completion; editing updates value.
  - `ResultsPanel.test.tsx`: existing case rows still render; with `renderTables`, `actual=[[1, "a"],[2, "b"]]` renders a table with cells `1`, `a`, `2`, `b`; hidden case still shows no expected/actual.
  - `AppShell.test.tsx`: nav contains Dashboard, Tracks, Quiz, Interview and no Playground.
- [ ] **Step 3: Implement types, hooks, editor/result/nav changes.**
- [ ] **Step 4: Run tests** — `cd frontend && npm run test -- src/lib src/components/CodeEditor.test.tsx src/components/ResultsPanel.test.tsx src/components/AppShell.test.tsx` — Expected: all pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: copy and adapt frontend shell, editor, and API hooks"`

---

### Task 12: Frontend pages — Dashboard, Tracks, Question, Study, Quiz, Interview

**Files:**
- Create: `frontend/src/pages/{Dashboard,Tracks,Question,Study,Quiz,Interview}.tsx`, `frontend/src/App.tsx` (routes), `frontend/src/components/{TrackCard,StudyPanel,QuizRunner,ApproachPanel}.tsx` (+ tests)
- Test: `Dashboard.test.tsx`, `Tracks.test.tsx`, `Question.test.tsx`, `Question.mobile.test.tsx`, `Study.test.tsx`, `Quiz.test.tsx`, `Interview.test.tsx`, `App.test.tsx` (adapt from dsa where counterparts exist)

**Interfaces / routes:**
- `/` Dashboard: XPBar, streak, track cards with mastery counts, continue card, recent activity, concept review counts.
- `/tracks` and `/tracks/:track`: `TrackCard` list; detail groups questions by topic; coding links `/questions/:slug`, conceptual links `/study/:slug`; shows mastery badges.
- `/questions/:slug` Question workspace (adapt dsa `Problem.tsx`): statement via `react-markdown`; editor `language = engine === "sql" ? "sql" : "python"`; hint ladder (coding only); Run/Submit via `useRunQuestion`; `ResultsPanel renderTables={engine === "sql"}`; `ApproachPanel` shows "Approach notes" button only when `approach_available` and fetches `GET /approach`; `MistakePicker`; `TutorPanel`; restores `last_code`; mobile `ViewTabs` (statement / code / results / tutor) same as dsa.
- `/study/:slug` Study page for conceptual questions: statement (markdown), "Reveal model answer" button (`useRevealConcept`) showing returned answer markdown, then self-rating buttons Got it / Needs review (`useRateConcept`), showing persisted rating; `TutorPanel`; no editor/hints/run.
- `/quiz` and `/quiz/:bank`: bank list; `QuizRunner` supports single and multi-select (`multi: true` → checkboxes + "Check answer"), shows correct/incorrect, highlights correct options, shows explanation, `community_recall` badge, source attribution/link; all grading client-side; no API mutation on answer.
- `/interview` and `/interview/:sessionId`: setup (track select `any|python|sql|pyspark`, difficulty, time limit) → workspace: question statement, timer, editor (engine language), Run/Submit against `/api/questions/{slug}/run`, interviewer chat SSE, no hint ladder/approach/tutor, Finish → report markdown + verdict.
- `App.tsx`: routes above + `*` → `NotFound`; `QueryClientProvider` + `AppShell`.

- [ ] **Step 1: Write failing tests**:
  - `Tracks.test.tsx`: renders tracks, clicking a track shows questions with coding/conceptual links.
  - `Question.test.tsx`: renders coding question, runs visible tests, shows results; `approach_available=false` hides Approach notes; SQL question renders table in results.
  - `Study.test.tsx`: answer not visible initially; clicking Reveal shows markdown answer; rating button posts rating.
  - `Quiz.test.tsx`: selecting wrong option shows explanation and correct option; multi-select requires check-answer click.
  - `Interview.test.tsx`: setup posts session and navigates to workspace; no hint control rendered.
  - `App.test.tsx`: routes render their pages (mock hooks).
- [ ] **Step 2: Run** — `cd frontend && npm run test -- src/pages` — Expected: FAIL.
- [ ] **Step 3: Implement pages and components** (adapt dsa `Problem.tsx`/`Quiz.tsx`/`Interview.tsx`/`Dashboard.tsx`/`Patterns.tsx` and test files).
- [ ] **Step 4: Run** — `cd frontend && npm run test && npm run typecheck` — Expected: all pass; then `make build` succeeds.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: add DE Academy pages for tracks, questions, study, quiz, interview"`

---

### Task 13: Tracks, `validate-content`, and the 8 code-backed Python questions

**Files:**
- Create: `content/tracks/{python,sql,pyspark,concepts}.yaml`
- Rewrite: `backend/app/content/validate.py`
- Create: `content/questions/python/<slug>/` for 8 questions below
- Test: `backend/tests/test_content_real.py`

**Tracks:** `python` (topics: `core-python`, `data-structures`, `data-lineage`, `streams-and-files`, `concurrency`, `pipelines-and-design`), `sql` (topics: `filtering`, `aggregation`, `window-functions`, `deduplication`, `joins`), `pyspark` (topics: `fundamentals`, `transformations`, `partitioning-and-performance`, `missing-data`, `window-functions`), `concepts` (topics: `delivery-semantics`, `data-modeling`, `platform`, `databricks-cert`). Each with title, description, `order` 1–4, `notes` (2–3 study tips).

**Python migration table** (source files in `/home/yss/workspace/study_DE_interviews/`; every folder gets `meta.yaml`, `statement.md`, `approach.md` from the seed docstring, 4-hint `hints.yaml`, `starter.py`, `reference.py`, `tests.yaml` with ≥2 visible + ≥4 hidden cases; use the seed file's logic as reference but expose one clean entry point with JSON-serializable args/returns):

| Source | slug | Mode / entry point |
|---|---|---|
| `python/q1_anagrams.py` | `anagrams` | cases — `are_anagrams(a: str, b: str) -> bool` |
| `python/q2_reverse_string.py` | `reverse-string` | cases — `reverse_string(s: str) -> str` |
| `python/q3_first_unique_char.py` | `first-unique-char` | cases — `first_unique_char(s: str) -> str \| None` |
| `python/q4_flatten_list.py` | `flatten-nested-list` | cases — `flatten(nested: list) -> list` (strings are leaves) |
| `python/q5_lru_cache.py` | `lru-cache` | operations — class `LRUCache(capacity)`, `get -> int` (-1 on miss), `put -> None` |
| `python/q6_find_duplicates.py` | `find-duplicates` | cases — `find_duplicates(items: list) -> list` (first-seen order) |
| `python/q38_data_lineage_dfs.py` | `lineage-affected-tables` | cases — `affected_tables(edges: list[list[str]], seed: str) -> list[str]` sorted |
| `python/q39_data_lineage_bfs.py` | `lineage-shortest-path` | cases — `shortest_path(edges: list[list[str]], source: str, target: str) -> list[str] \| None` (lexicographic tie-break) |

**Interfaces:**
- `backend/app/content/validate.py`: `main()` loads `Settings().content_dir` via `load_content`, runs `run_question(question, question.reference_code or "", settings, visible_only=False)` for every `type == "coding"` question, prints `FAIL <slug>: <status>` to stderr and exits 1 on any failure, else prints `validated N reference solutions`. `make validate-content` runs `cd backend && .venv/bin/python -m app.content.validate`.

- [ ] **Step 1: Write `test_content_real.py`** loading `ROOT/"content"`: asserts the four track slugs exist; asserts the 8 Python slugs exist with `meta.engine == "python"`; asserts `lru-cache` has operations cases and the other 7 have cases; asserts every coding question has 4 hints, ≥2 visible and ≥4 hidden cases, and `approach.md` text.
- [ ] **Step 2: Run** — Expected: FAIL (content missing).
- [ ] **Step 3: Author tracks, 8 question folders, and `validate.py`.** Hidden cases must vary inputs/sizes so hardcoding fails. For operations cases first `expected` is `null`; `ops[0][0]` is `LRUCache`.
- [ ] **Step 4: Verify** — `make validate-content` → Expected: `validated 8 reference solutions`; `cd backend && .venv/bin/pytest tests/test_content_real.py tests/test_content.py -q` → pass.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "content: add DE tracks and 8 code-backed Python questions"`

---

### Task 14: SQL seed bank — 6 questions

**Files:**
- Create: `content/questions/sql/<slug>/` for: `top-earners-per-department` (`sql/q1_top_earners.py`), `recent-hires` (`sql/q2_recent_hires.py`), `cumulative-salary` (`sql/q3_cumulative_salary.py`), `large-departments` (`sql/q4_dept_headcount.py`), `dedup-without-distinct` (`sql/q5_dedup_no_distinct.py`), `above-department-average` (`sql/q6_above_dept_avg.py`)
- Modify: `backend/tests/test_content_real.py` (expect 6 SQL questions; total coding 14)

**Interfaces / conventions:**
- Each folder: `meta.yaml` (`track: sql`, `type: coding`, `engine: sql`, `difficulty`, `estimated_minutes`, `time_complexity`, `space_complexity`, topics matching the `sql` track, no `function_name`/`parameters`), `statement.md` (task, table schemas, expected output columns/order, NULL/ordering rules), `approach.md` (key idea + anti-pattern from seed docstring), 4 hints, `starter.sql` (`-- Write a single SELECT or WITH ... SELECT query`), `reference.sql` (the seed query), `tests.yaml` (`schema:` DDL+INSERT; ≥2 visible + ≥4 hidden cases; hidden cases provide their own `schema:` seed variation; `expected` rows as lists; set `order_matters: true` only when the statement fixes row order, otherwise add an `ORDER BY`-free statement with explicit unordered comparison).

- [ ] **Step 1: Author all 6 folders.** Include window-function framing in statements where the seed docstring distinguishes `ROW_NUMBER` vs `DENSE_RANK` (q1), `DISTINCT`-free dedup (q5), and correlated/self-join or window average (q6).
- [ ] **Step 2: Update `test_content_real.py`** (SQL count 6, total coding 14).
- [ ] **Step 3: Verify** — `make validate-content` → Expected: `validated 14 reference solutions`; `cd backend && .venv/bin/pytest tests/test_content_real.py tests/test_sql_runner.py -q` → pass.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "content: migrate 6 SQL questions with DuckDB fixtures"`

---

### Task 15: PySpark seed bank — 6 questions

**Files:**
- Create: `content/questions/pyspark/<slug>/` (see table); modify `backend/tests/test_content_real.py` (PySpark count 6, total coding 20)

**Conventions:** all six are `type: coding`, `engine: pyspark`; `meta.parameters` lists the arguments **after** the implicit `spark`; `tests.yaml` has `tables:` fixtures (`schema: [[col, ddl_type], ...]`, `rows:`) and ≥2 visible + ≥4 hidden `cases` using `call:` (`{param: {table: name}}` or `{param: {value: ...}}`) with expected rows. Statement asks for a concrete transform; `approach.md` carries the seed docstring's conceptual explanation (narrow/wide, partitioning, null semantics, windows, cache/persist, repartition/coalesce).

| Source | slug | Entry function (spark implicit) | Correctness target |
|---|---|---|---|
| `pyspark/q1_narrow_wide.py` | `wide-narrow-aggregate` | `category_totals(spark, sales)` → DataFrame rows `[category, total]` | narrow filter+select then wide `groupBy` sum |
| `pyspark/q2_partitioning.py` | `key-partition-spread` | `key_partition_spread(spark, events)` → DataFrame `[key, partition_count]` after `repartition(4, "key")` using `spark_partition_id()` | every key has `partition_count == 1` |
| `pyspark/q3_missing_values.py` | `null-profile` | `null_profile(spark, people)` → DataFrame `[column_name, null_count]` | one row per column with its null count |
| `pyspark/q4_window_functions.py` | `top-n-per-department` | `top_per_department(spark, employees, n)` → DataFrame `[dept, name, salary]` | top `n` by salary desc per dept, ties by name asc |
| `pyspark/q5_cache_persist.py` | `cache-reused-summary` | `customer_summary(spark, orders)` → DataFrame `[customer_id, order_count, total]` | aggregation result reused; approach teaches cache/persist |
| `pyspark/q6_repartition_coalesce.py` | `repartition-coalesce-keys` | `key_partition_report(spark, events)` → DataFrame `[key, partition_count]` after `repartition(5, "key").coalesce(2)` | every key has `partition_count == 1` |

- [ ] **Step 1: Author all 6 folders** with starter stubs (`def fn(spark, ...): raise NotImplementedError`), reference implementations adapted from the seed files, 4 hints each, and varied hidden fixtures (e.g., NULL-heavy rows, ties, extra keys).
- [ ] **Step 2: Update `test_content_real.py`** (PySpark count 6, total coding 20).
- [ ] **Step 3: Verify** — `make validate-content` → Expected: `validated 20 reference solutions`; `cd backend && .venv/bin/pytest tests/test_content_real.py tests/test_pyspark_runner.py -q` → pass.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "content: migrate 6 PySpark questions with table fixtures"`

---

### Task 16: Final verification and project docs

**Files:**
- Create: `README.md`, `CLAUDE.md`, `backend/tests/test_api_e2e.py` (optional smoke against fixture content), finalize `.env.example`
- Modify: `Makefile` (`check`, `test`, `build` finalized for backend + frontend)

**Interfaces:** none new.

- [ ] **Step 1: Write README and CLAUDE.md** — project state, layout, commands (`make install`, `make setup-jre`, `make dev-backend`, `make dev-frontend`, `make test`, `make check`, `make validate-content`, `make build`), three engines and limits, content format, domain rules (hints, XP, mastery, streaks, hidden-test confidentiality, quiz no-DB), ports 8010/5180, local-only safety. Reference the spec and this plan.
- [ ] **Step 2: Run full checks** — `make check` (Expected: ruff/mypy/pytest/oxlint/tsc/vitest all pass) and `make validate-content` (Expected: `validated 20 reference solutions`).
- [ ] **Step 3: Build and smoke test** — `make build` succeeds; start `make dev-backend` briefly and run `curl -s http://127.0.0.1:8010/api/health` (Expected `{"status":"ok"}`), `curl -s http://127.0.0.1:8010/api/tracks` (4 tracks), then stop the server process you started.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "docs: add DE Academy README, CLAUDE.md, and final verification"`

