async def test_full_study_loop_smoke(client):
    tracks = (await client.get("/api/tracks")).json()
    assert len(tracks) == 2
    detail = (await client.get("/api/questions/sum-two")).json()
    assert detail["starter_code"]
    submit = await client.post(
        "/api/questions/sum-two/run",
        json={"code": "def add(a, b):\n    return a + b\n", "mode": "submit"},
    )
    assert submit.status_code == 200
    body = submit.json()
    assert body["status"] == "passed"
    assert body["xp_awarded"] == 100
    dashboard = (await client.get("/api/dashboard")).json()
    assert dashboard["profile"]["total_xp"] == 100
    assert dashboard["recent_activity"]
    assert dashboard["continue_question"]["slug"] == "sum-two"
    profile = (await client.get("/api/profile")).json()
    assert profile["solved_count"] == 1
    quiz = (await client.get("/api/quizzes/demo-bank")).json()
    assert len(quiz["items"]) == 2
