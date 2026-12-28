from pathlib import Path

from app.content.registry import load_content

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "content"

PYTHON_SEED_SLUGS = {
    "anagrams",
    "reverse-string",
    "first-unique-char",
    "flatten-nested-list",
    "lru-cache",
    "find-duplicates",
    "lineage-affected-tables",
    "lineage-shortest-path",
}


def test_tracks_exist():
    bundle = load_content(CONTENT)
    assert set(bundle.tracks) == {"python", "sql", "pyspark", "concepts"}
    for track in bundle.tracks.values():
        assert track.title
        assert track.description
        assert track.topics
        assert 2 <= len(track.notes) <= 3


def test_python_seed_questions():
    bundle = load_content(CONTENT)
    for slug in PYTHON_SEED_SLUGS:
        assert slug in bundle.questions, slug
        question = bundle.questions[slug]
        assert question.meta.engine == "python"
        assert question.meta.type == "coding"
        assert question.meta.track == "python"
    lru = bundle.questions["lru-cache"]
    assert lru.operations
    assert not lru.cases
    for slug in PYTHON_SEED_SLUGS - {"lru-cache"}:
        question = bundle.questions[slug]
        assert question.cases, slug
        assert not question.operations, slug


SQL_SEED_SLUGS = {
    "top-earners-per-department",
    "recent-hires",
    "cumulative-salary",
    "large-departments",
    "dedup-without-distinct",
    "above-department-average",
}


def test_sql_seed_questions():
    bundle = load_content(CONTENT)
    for slug in SQL_SEED_SLUGS:
        assert slug in bundle.questions, slug
        question = bundle.questions[slug]
        assert question.meta.engine == "sql"
        assert question.meta.type == "coding"
        assert question.meta.track == "sql"
        assert question.sql_tests is not None
    sql_questions = [
        question
        for question in bundle.questions.values()
        if question.meta.engine == "sql"
    ]
    assert len(sql_questions) == 6
    coding = [
        question
        for question in bundle.questions.values()
        if question.meta.type == "coding"
    ]
    assert len(coding) == 20


PYSPARK_SEED_SLUGS = {
    "wide-narrow-aggregate",
    "key-partition-spread",
    "null-profile",
    "top-n-per-department",
    "cache-reused-summary",
    "repartition-coalesce-keys",
}


def test_pyspark_seed_questions():
    bundle = load_content(CONTENT)
    for slug in PYSPARK_SEED_SLUGS:
        assert slug in bundle.questions, slug
        question = bundle.questions[slug]
        assert question.meta.engine == "pyspark"
        assert question.meta.type == "coding"
        assert question.meta.track == "pyspark"
        assert question.spark_tests is not None
    spark_questions = [
        question
        for question in bundle.questions.values()
        if question.meta.engine == "pyspark"
    ]
    assert len(spark_questions) == 6
    coding = [
        question
        for question in bundle.questions.values()
        if question.meta.type == "coding"
    ]
    assert len(coding) == 20


def test_all_coding_questions_have_hints_cases_and_approach():
    bundle = load_content(CONTENT)
    coding = [
        question
        for question in bundle.questions.values()
        if question.meta.type == "coding"
    ]
    assert len(coding) >= 8
    for question in coding:
        slug = question.meta.slug
        assert sorted(hint.level for hint in question.hints) == [1, 2, 3, 4], slug
        assert question.approach and question.approach.strip(), slug
        if question.operations:
            cases = question.operations
        elif question.cases:
            cases = question.cases
        elif question.sql_tests is not None:
            cases = question.sql_tests.cases
        elif question.spark_tests is not None:
            cases = question.spark_tests.cases
        else:
            continue
        visible = sum(1 for case in cases if case.visible)
        hidden = len(cases) - visible
        assert visible >= 2, slug
        assert hidden >= 4, slug
