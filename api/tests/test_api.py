from datetime import date

from fastapi.testclient import TestClient

from api import engine
from api.main import app

c = TestClient(app)


def test_intervals_walk_1_3_7_14_30():
    item, on, seen = engine.new_item("x", date(2026, 1, 1)), date(2026, 1, 2), []
    for _ in range(5):
        item = engine.review(item, correct=True, confidence=5, on=on)
        seen.append(engine.INTERVALS[item.stage])
        on = item.next_due
    assert seen == [1, 3, 7, 14, 30]


def test_weak_repeats_tomorrow():
    item = engine.RevisionItem("x", 2, date(2026, 1, 1))
    out = engine.review(item, correct=False, confidence=2, on=date(2026, 1, 10))
    assert out.next_due == date(2026, 1, 11) and out.stage == 1 and out.lapses == 1


def test_plan_defers_lowest_priority_not_drops():
    blocks = [{"block": b, "title": b, "minutes": 60} for b in "ABCD"]
    r = engine.plan_today(blocks, [{"block": "A", "title": "hard", "minutes": 60}])
    assert r["planned_minutes"] <= 240 and [d["block"] for d in r["deferred"]] == ["D"]


def test_readiness_flags_missing_mock_evidence():
    r = engine.readiness(days_completed=120, dsa_solved=140, dsa_target=140, avg_mastery=4, mock_scores=[],
                         milestones_done=36, milestones_total=36, applications=40)
    assert r["score"] <= 70 and r["evidence"] == "insufficient"


def test_http_endpoints_and_validation():
    assert c.get("/health").json() == {"status": "ok"}
    ok = c.post("/revision/review", json={"id": "a", "correct": True, "confidence": 5, "on": "2026-01-02"})
    assert ok.status_code == 200 and ok.json()["next_due"] == "2026-01-03"
    assert c.post("/revision/review", json={"id": "a", "correct": True, "confidence": 9, "on": "2026-01-02"}).status_code == 422
